import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { Order } from '@features/orders/entities/order.entity';
import { OrderDetail } from '@features/orders/entities/order-detail.entity';
import { Product } from '@features/products/entities/product.entity';
import { Shipment } from '@features/shipping/entities/shipment.entity';
import { WarrantySerial } from './entities/warranty-serial.entity';

/** "ab 12-34 " → "AB12-34" */
export const normalizeSerial = (s: string) => s.replace(/\s+/g, '').toUpperCase();

const addMonths = (date: Date, months: number) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

@Injectable()
export class WarrantyService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(WarrantySerial)
    private readonly serialRepo: Repository<WarrantySerial>,
  ) {}

  /**
   * Admin nhập serial cho từng dòng hàng của đơn (ghi đè danh sách cũ của dòng đó).
   * Đơn đã giao → tính luôn ngày bắt đầu / hết hạn bảo hành.
   */
  async setSerials(orderId: number, items: { order_detail_id: number; serials: string[] }[]) {
    await this.dataSource.transaction(async (manager) => {
      const order = await manager.getRepository(Order).findOne({ where: { id: orderId } });
      if (!order) throw new NotFoundException(`Đơn hàng #${orderId} không tồn tại`);
      if (['cancelled', 'refunded'].includes(order.status)) {
        throw new BadRequestException('Không nhập serial cho đơn đã huỷ / hoàn tiền');
      }

      const details = await manager.getRepository(OrderDetail).find({ where: { order_id: orderId } });
      const detailById = new Map(details.map((d) => [d.id, d]));
      const products = await manager
        .getRepository(Product)
        .find({ select: { id: true, warranty_months: true }, where: { id: In(details.map((d) => d.product_id)) } });
      const monthsByProduct = new Map(products.map((p) => [p.id, p.warranty_months ?? 12]));
      const startDate = order.status === 'delivered' ? await this.deliveredAt(manager, order) : null;

      const all: string[] = [];
      for (const item of items) {
        const detail = detailById.get(item.order_detail_id);
        if (!detail) throw new BadRequestException('Dòng hàng không thuộc đơn này');
        const serials = [...new Set(item.serials.map(normalizeSerial).filter(Boolean))];
        if (serials.length > detail.quantity) {
          throw new BadRequestException(`Dòng hàng chỉ có ${detail.quantity} sản phẩm nhưng nhập ${serials.length} serial`);
        }
        all.push(...serials);
        item.serials = serials;
      }
      if (new Set(all).size !== all.length) throw new BadRequestException('Có serial bị nhập trùng trong đơn');

      // Serial đã gán cho đơn khác → báo lỗi (không gán 1 thiết bị cho 2 đơn)
      if (all.length) {
        const taken = await manager.getRepository(WarrantySerial).find({
          where: { serial: In(all), order_id: Not(orderId) },
        });
        if (taken.length) {
          throw new ConflictException(`Serial đã được dùng ở đơn khác: ${taken.map((t) => t.serial).join(', ')}`);
        }
      }

      for (const item of items) {
        const detail = detailById.get(item.order_detail_id)!;
        const months = monthsByProduct.get(detail.product_id) ?? 12;
        await manager.getRepository(WarrantySerial).delete({ order_detail_id: detail.id });
        if (item.serials.length) {
          await manager.getRepository(WarrantySerial).insert(
            item.serials.map((serial) => ({
              serial,
              order_id: orderId,
              order_detail_id: detail.id,
              product_id: detail.product_id,
              warranty_months: months,
              start_date: startDate,
              end_date: startDate ? addMonths(startDate, months) : null,
            })),
          );
        }
      }
    });
    return this.findForOrder(orderId);
  }

  /** Đơn giao thành công → bắt đầu tính bảo hành cho các serial đã nhập */
  async activateForOrder(manager: EntityManager, orderId: number, deliveredAt: Date) {
    const serials = await manager.getRepository(WarrantySerial).find({ where: { order_id: orderId, start_date: IsNull() } });
    for (const s of serials) {
      await manager.getRepository(WarrantySerial).update(s.id, {
        start_date: deliveredAt,
        end_date: addMonths(deliveredAt, s.warranty_months),
      });
    }
  }

  findForOrder(orderId: number) {
    return this.serialRepo.find({ where: { order_id: orderId }, order: { order_detail_id: 'ASC', id: 'ASC' } });
  }

  /** Tra cứu công khai — không trả thông tin cá nhân của người mua */
  async lookup(rawSerial: string) {
    const serial = normalizeSerial(rawSerial ?? '');
    if (serial.length < 3) throw new BadRequestException('Vui lòng nhập số serial (in trên tem thiết bị hoặc hộp)');
    const found = await this.serialRepo.findOne({
      where: { serial },
      relations: { product: { images: true } },
    });
    if (!found) {
      throw new NotFoundException(
        'Không tìm thấy serial này. Kiểm tra lại các ký tự (dễ nhầm số 0 và chữ O), hoặc gọi hotline để được hỗ trợ.',
      );
    }
    const now = new Date();
    const status = !found.start_date ? 'pending' : found.end_date && found.end_date < now ? 'expired' : 'active';
    return {
      serial: found.serial,
      status,
      warranty_months: found.warranty_months,
      start_date: found.start_date,
      end_date: found.end_date,
      days_left:
        status === 'active' && found.end_date ? Math.ceil((found.end_date.getTime() - now.getTime()) / 86_400_000) : 0,
      product: found.product
        ? {
            id: found.product.id,
            name: found.product.name,
            slug: found.product.slug,
            sku: found.product.sku,
            image_url: found.product.images?.sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url ?? null,
          }
        : null,
    };
  }

  /** Ngày giao thành công: theo vận đơn, không có thì theo ngày thanh toán / cập nhật đơn */
  private async deliveredAt(manager: EntityManager, order: Order) {
    const shipment = await manager
      .getRepository(Shipment)
      .findOne({ where: { order_id: order.id, actual_delivery_date: Not(IsNull()) }, order: { id: 'DESC' } });
    return shipment?.actual_delivery_date ?? order.paid_at ?? order.updated_at;
  }
}
