import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '@features/products/entities/product.entity';
import { CustomersService } from '@features/customers/customers.service';
import { Wishlist } from './entities/wishlist.entity';
import { WishlistItem } from './entities/wishlist-item.entity';

@Injectable()
export class WishlistService {
  constructor(
    @InjectRepository(Wishlist)
    private readonly wishlistRepo: Repository<Wishlist>,
    @InjectRepository(WishlistItem)
    private readonly itemRepo: Repository<WishlistItem>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly customersService: CustomersService,
  ) {}

  /** Danh sách đầy đủ kèm thông tin sản phẩm (mới thêm lên đầu) */
  async getItems(userId: number) {
    const wishlist = await this.findOrCreate(userId);
    const items = await this.itemRepo
      .createQueryBuilder('i')
      .innerJoinAndSelect('i.product', 'p')
      .leftJoinAndSelect('p.images', 'img')
      .leftJoinAndSelect('p.rating_summary', 'rating_summary')
      .where('i.wishlist_id = :id', { id: wishlist.id })
      .orderBy('i.added_at', 'DESC')
      .addOrderBy('img.sort_order', 'ASC')
      .getMany();
    return items.map((i) => ({
      id: i.id,
      added_at: i.added_at,
      product: i.product,
    }));
  }

  /** Chỉ id sản phẩm — dùng để tô trái tim trên thẻ sản phẩm */
  async getProductIds(userId: number): Promise<number[]> {
    const wishlist = await this.findOrCreate(userId);
    const rows = await this.itemRepo.find({
      select: { product_id: true },
      where: { wishlist_id: wishlist.id },
    });
    return rows.map((r) => r.product_id);
  }

  async add(userId: number, productId: number) {
    if (!(await this.productRepo.exists({ where: { id: productId } }))) {
      throw new NotFoundException(`Sản phẩm #${productId} không tồn tại`);
    }
    const wishlist = await this.findOrCreate(userId);
    // INSERT IGNORE: bấm 2 lần / 2 tab cùng lúc không lỗi trùng unique key
    await this.itemRepo
      .createQueryBuilder()
      .insert()
      .orIgnore()
      .values({ wishlist_id: wishlist.id, product_id: productId })
      // Bản ghi bị bỏ qua không có insertId → không để TypeORM đọc lại cột sinh tự động
      .updateEntity(false)
      .execute();
    return this.getProductIds(userId);
  }

  async remove(userId: number, productId: number) {
    const wishlist = await this.findOrCreate(userId);
    await this.itemRepo.delete({
      wishlist_id: wishlist.id,
      product_id: productId,
    });
    return this.getProductIds(userId);
  }

  private async findOrCreate(userId: number): Promise<Wishlist> {
    const customer = await this.customersService.findOrCreateByUserId(userId);
    const existing = await this.wishlistRepo.findOne({
      where: { customer_id: customer.id },
      order: { id: 'ASC' },
    });
    if (existing) return existing;
    return this.wishlistRepo.save(
      this.wishlistRepo.create({ customer_id: customer.id }),
    );
  }
}
