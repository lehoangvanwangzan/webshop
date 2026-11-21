import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ShippingProvider } from './entities/shipping-provider.entity';
import { ShippingMethod } from './entities/shipping-method.entity';
import { Shipment } from './entities/shipment.entity';

/** Đơn vị vận chuyển phổ biến — tự tạo khi khởi động nếu DB chưa có */
const DEFAULT_PROVIDERS = [
  { provider_code: 'self', provider_name: 'Shop tự giao' },
  { provider_code: 'ghn', provider_name: 'Giao Hàng Nhanh (GHN)' },
  { provider_code: 'ghtk', provider_name: 'Giao Hàng Tiết Kiệm (GHTK)' },
  { provider_code: 'viettelpost', provider_name: 'Viettel Post' },
  { provider_code: 'jt', provider_name: 'J&T Express' },
  { provider_code: 'spx', provider_name: 'SPX Express' },
  { provider_code: 'vnpost', provider_name: 'VNPost' },
];

export interface CreateShipmentInput {
  orderId: number;
  orderNumber: string;
  providerId: number;
  trackingNumber?: string;
  recipientAddress: string;
  shippingFee: number;
}

@Injectable()
export class ShippingService implements OnModuleInit {
  private readonly logger = new Logger(ShippingService.name);

  constructor(
    @InjectRepository(ShippingProvider)
    private readonly providerRepo: Repository<ShippingProvider>,
    @InjectRepository(ShippingMethod)
    private readonly methodRepo: Repository<ShippingMethod>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
  ) {}

  async onModuleInit() {
    for (const p of DEFAULT_PROVIDERS) {
      let provider = await this.providerRepo.findOne({
        where: { provider_code: p.provider_code },
      });
      if (!provider) {
        provider = await this.providerRepo.save(this.providerRepo.create(p));
        this.logger.log(`Đã tạo đơn vị vận chuyển "${p.provider_code}"`);
      }
      if (
        !(await this.methodRepo.exists({ where: { provider_id: provider.id } }))
      ) {
        await this.methodRepo.save(
          this.methodRepo.create({
            provider_id: provider.id,
            method_name: 'Tiêu chuẩn',
          }),
        );
      }
    }
  }

  findActiveProviders() {
    return this.providerRepo.find({
      where: { is_active: true },
      order: { id: 'ASC' },
    });
  }

  /** Tạo vận đơn khi đơn chuyển sang "Đang giao" (chạy trong transaction cập nhật trạng thái) */
  async createShipment(manager: EntityManager, input: CreateShipmentInput) {
    const provider = await manager
      .getRepository(ShippingProvider)
      .findOne({ where: { id: input.providerId, is_active: true } });
    if (!provider)
      throw new BadRequestException('Đơn vị vận chuyển không hợp lệ');

    const trackingNumber =
      input.trackingNumber?.trim().toUpperCase() ||
      (provider.provider_code === 'self' ? `${input.orderNumber}-SHIP` : '');
    if (!trackingNumber)
      throw new BadRequestException(
        `Vui lòng nhập mã vận đơn của ${provider.provider_name}`,
      );

    const repo = manager.getRepository(Shipment);
    const duplicate = await repo.findOne({
      where: { tracking_number: trackingNumber },
    });
    if (duplicate && duplicate.order_id !== input.orderId) {
      throw new ConflictException(
        `Mã vận đơn ${trackingNumber} đã được dùng cho đơn khác`,
      );
    }

    const method = await manager
      .getRepository(ShippingMethod)
      .findOneOrFail({ where: { provider_id: provider.id } });
    // Giao lại cùng đơn (sau khi giao thất bại) → cập nhật vận đơn cũ thay vì tạo mới
    const existing =
      duplicate ??
      (await repo.findOne({
        where: { order_id: input.orderId },
        order: { id: 'DESC' },
      }));
    const data = {
      order_id: input.orderId,
      provider_id: provider.id,
      shipping_method_id: method.id,
      tracking_number: trackingNumber,
      recipient_address: input.recipientAddress,
      shipping_fee: input.shippingFee,
      shipped_date: new Date(),
      status: 'in_transit' as const,
    };
    if (existing) await repo.update(existing.id, data);
    else await repo.save(repo.create(data));
  }

  /** Đơn giao thành công → cập nhật vận đơn */
  async markDelivered(manager: EntityManager, orderId: number) {
    await manager
      .getRepository(Shipment)
      .update(
        { order_id: orderId, status: 'in_transit' },
        { status: 'delivered', actual_delivery_date: new Date() },
      );
  }

  /** Vận đơn mới nhất của đơn (để hiển thị cho khách / admin) */
  async findForOrder(orderId: number) {
    const s = await this.shipmentRepo.findOne({
      where: { order_id: orderId },
      relations: { provider: true },
      order: { id: 'DESC' },
    });
    return s
      ? {
          provider_name: s.provider?.provider_name ?? null,
          provider_code: s.provider?.provider_code ?? null,
          tracking_number: s.tracking_number,
          status: s.status,
          shipped_date: s.shipped_date,
          actual_delivery_date: s.actual_delivery_date,
        }
      : null;
  }
}
