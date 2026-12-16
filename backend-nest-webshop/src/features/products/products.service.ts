import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { PaginatedResponse } from '@shared/types/pagination.type';
import { Category } from '@features/categories/entities/category.entity';
import { ChildCategory } from '@features/categories/entities/child-category.entity';
import { Brand } from '@features/brands/entities/brand.entity';

const MAX_IMAGES = 9;

/** Giá bán thực tế — cùng quy tắc với utils/product-price.ts */
const EFFECTIVE_PRICE_SQL =
  '(CASE WHEN p.discount_price > 0 AND p.discount_price < p.price THEN p.discount_price ELSE p.price END)';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,

    @InjectRepository(ProductImage)
    private readonly imageRepo: Repository<ProductImage>,

    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,

    @InjectRepository(ChildCategory)
    private readonly childCategoryRepo: Repository<ChildCategory>,

    @InjectRepository(Brand)
    private readonly brandRepo: Repository<Brand>,
  ) {}

  async findAll(query: QueryProductsDto): Promise<PaginatedResponse<Product>> {
    const {
      page = 1,
      limit = 20,
      search,
      is_active,
      is_featured,
      in_stock,
      min_price,
      max_price,
      sort = 'newest',
    } = query;
    let { category_id, child_category_id, brand_id } = query;
    const empty = { items: [], total: 0, page, limit, totalPages: 0 };

    // Link từ menu dùng slug: slug có thể là danh mục cha hoặc danh mục con
    if (query.category) {
      const parent = await this.categoryRepo.findOne({ where: { slug: query.category } });
      if (parent) {
        category_id = parent.id;
      } else {
        const child = await this.childCategoryRepo.findOne({ where: { slug: query.category } });
        if (!child) return empty;
        child_category_id = child.id;
      }
    }
    if (query.brand) {
      const brand = await this.brandRepo.findOne({ where: { slug: query.brand } });
      if (!brand) return empty;
      brand_id = brand.id;
    }

    // 1. Tạo QueryBuilder cơ bản để lọc
    const qb = this.productRepo.createQueryBuilder('p');

    if (search) {
      qb.andWhere('(p.name LIKE :s OR p.sku LIKE :s)', { s: `%${search}%` });
    }
    if (is_active !== undefined && is_active !== null) {
      qb.andWhere('p.is_active = :is_active', { is_active });
    }
    if (is_featured !== undefined && is_featured !== null) {
      qb.andWhere('p.is_featured = :is_featured', { is_featured: Boolean(is_featured) });
    }
    if (category_id) {
      qb.andWhere('p.category_id = :category_id', { category_id });
    }
    if (child_category_id) {
      qb.andWhere('p.child_category_id = :child_category_id', { child_category_id });
    }
    if (brand_id) {
      qb.andWhere('p.brand_id = :brand_id', { brand_id });
    }
    if (in_stock) {
      qb.andWhere('p.stock > 0');
    }
    if (min_price !== undefined) {
      qb.andWhere(`${EFFECTIVE_PRICE_SQL} >= :min_price`, { min_price });
    }
    if (max_price !== undefined) {
      qb.andWhere(`${EFFECTIVE_PRICE_SQL} <= :max_price`, { max_price });
    }

    // 2. Lấy tổng số lượng (để phân trang)
    const total = await qb.getCount();

    // 3. Lấy danh sách ID của trang hiện tại (offset/limit vì qb chưa join, sắp xếp theo biểu thức)
    qb.select('p.id', 'id');
    switch (sort) {
      case 'price_asc':
        qb.orderBy(EFFECTIVE_PRICE_SQL, 'ASC');
        break;
      case 'price_desc':
        qb.orderBy(EFFECTIVE_PRICE_SQL, 'DESC');
        break;
      case 'name_asc':
        qb.orderBy('p.name', 'ASC');
        break;
      case 'featured':
        qb.orderBy('p.is_featured', 'DESC');
        break;
    }
    qb.addOrderBy('p.created_at', 'DESC').addOrderBy('p.id', 'DESC');

    const idRows = await qb
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{ id: number }>();

    const ids = idRows.map((r) => Number(r.id));

    if (ids.length === 0) {
      return { items: [], total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    // 4. Lấy đầy đủ thông tin cho các ID này, giữ nguyên thứ tự ở bước 3
    const rows = await this.productRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.category', 'category')
      .leftJoinAndSelect('p.child_category', 'child_category')
      .leftJoinAndSelect('p.brand', 'brand')
      .leftJoinAndSelect('p.images', 'images')
      .leftJoinAndSelect('p.rating_summary', 'rating_summary')
      .where('p.id IN (:...ids)', { ids })
      .orderBy('images.sort_order', 'ASC')
      .getMany();

    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = ids.map((id) => byId.get(id)).filter((p): p is Product => !!p);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: number): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id },
      relations: ['category', 'child_category', 'brand', 'images', 'rating_summary'],
      order: { images: { sort_order: 'ASC' } },
    });
    if (!product) {
      throw new NotFoundException(`Sản phẩm #${id} không tồn tại`);
    }
    return product;
  }

  /** Trang chi tiết: thêm số lượng đã bán (đơn chưa huỷ / hoàn tiền) */
  /** Trang chi tiết theo slug (link thân thiện SEO) */
  async findBySlugWithStats(slug: string): Promise<Product & { sold_count: number }> {
    const found = await this.productRepo.findOne({ select: { id: true }, where: { slug } });
    if (!found) throw new NotFoundException(`Sản phẩm "${slug}" không tồn tại`);
    return this.findOneWithStats(found.id);
  }

  /** Dữ liệu cho sitemap.xml: sản phẩm đang bán */
  findForSitemap() {
    return this.productRepo.find({
      select: { slug: true, updated_at: true },
      where: { is_active: 1 },
      order: { updated_at: 'DESC' },
    });
  }

  async findOneWithStats(id: number): Promise<Product & { sold_count: number }> {
    const [product, sold] = await Promise.all([
      this.findOne(id),
      this.productRepo.manager
        .createQueryBuilder()
        .select('COALESCE(SUM(d.quantity), 0)', 'sold')
        .from('shop_order_details', 'd')
        .innerJoin('shop_orders', 'o', 'o.id = d.order_id')
        .where('d.product_id = :id', { id })
        .andWhere("o.status NOT IN ('cancelled', 'refunded')")
        .getRawOne<{ sold: string }>(),
    ]);
    return Object.assign(product, { sold_count: Number(sold?.sold ?? 0) });
  }

  async create(dto: CreateProductDto): Promise<Product> {
    const existing = await this.productRepo.findOne({
      where: [{ slug: dto.slug }, { sku: dto.sku }],
    });
    if (existing) {
      throw new ConflictException('Slug hoặc SKU đã tồn tại');
    }
    const product = this.productRepo.create(dto);
    const saved = await this.productRepo.save(product);

    // Tạo thư mục ảnh riêng cho sản phẩm
    const dir = this.productImageDir(saved.id);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    return saved;
  }

  async update(id: number, dto: UpdateProductDto): Promise<Product> {
    await this.productRepo.update(id, dto);
    return this.findOne(id);
  }

  async remove(id: number): Promise<{ deleted: boolean }> {
    await this.findOne(id);
    const ordered = await this.productRepo.manager
      .createQueryBuilder()
      .from('shop_order_details', 'd')
      .where('d.product_id = :id', { id })
      .getExists();
    if (ordered) {
      throw new BadRequestException('Sản phẩm đã có trong đơn hàng — hãy chuyển sang "Ngừng bán" thay vì xoá');
    }

    // Các bảng phụ chỉ phục vụ chính sản phẩm (FK RESTRICT) → xoá trước.
    // Giỏ hàng: sản phẩm bị xoá thì cũng bỏ khỏi giỏ của khách.
    // Kho / nhà cung cấp là dữ liệu nghiệp vụ → không tự xoá, báo lỗi rõ ràng bên dưới.
    const OWNED_TABLES = [
      'shop_cart_items',
      'shop_wishlist_items',
      'shop_stock_alerts',
      'shop_product_reviews',
      'shop_product_rating_summary',
      'shop_product_price_history',
      'shop_product_analytics',
      'shop_bulk_pricing',
    ];
    try {
      await this.productRepo.manager.transaction(async (manager) => {
        const carts: { cart_id: number }[] = await manager.query(
          'SELECT DISTINCT cart_id FROM shop_cart_items WHERE product_id = ?',
          [id],
        );
        for (const table of OWNED_TABLES) {
          await manager.query(`DELETE FROM ${table} WHERE product_id = ?`, [id]);
        }
        // Tính lại tổng của các giỏ vừa bỏ sản phẩm
        if (carts.length) {
          await manager.query(
            `UPDATE shop_carts c SET
               total_items = (SELECT COALESCE(SUM(i.quantity), 0) FROM shop_cart_items i WHERE i.cart_id = c.id),
               total_amount = (SELECT COALESCE(SUM(i.quantity * i.unit_price), 0) FROM shop_cart_items i WHERE i.cart_id = c.id)
             WHERE c.id IN (?)`,
            [carts.map((c) => c.cart_id)],
          );
        }
        await manager.delete(Product, id);
      });
    } catch (e) {
      const err = e as { code?: string; sqlMessage?: string };
      if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
        const table = err.sqlMessage?.match(/`([a-z_]+)`, CONSTRAINT/)?.[1] ?? 'dữ liệu khác';
        throw new BadRequestException(
          `Không xoá được: sản phẩm còn được dùng trong "${table}" (kho/nhà cung cấp…). Hãy chuyển sang "Ngừng bán" thay vì xoá`,
        );
      }
      throw e;
    }

    // Xoá thư mục ảnh của sản phẩm
    const dir = this.productImageDir(id);
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    return { deleted: true };
  }

  /* ─── Image methods ─── */

  async addImages(
    productId: number,
    files: Express.Multer.File[],
  ): Promise<ProductImage[]> {
    const product = await this.findOne(productId);

    const currentCount = await this.imageRepo.count({
      where: { product_id: productId },
    });

    if (currentCount + files.length > MAX_IMAGES) {
      // Xoá file vừa upload nếu vượt giới hạn
      files.forEach((f) => fs.existsSync(f.path) && fs.unlinkSync(f.path));
      throw new BadRequestException(
        `Sản phẩm đã có ${currentCount} ảnh. Chỉ được thêm tối đa ${MAX_IMAGES - currentCount} ảnh nữa.`,
      );
    }

    const nextOrder = currentCount;
    const images = files.map((file, i) => {
      const relPath = `/picture/shop_product_images/${product.id}/${path.basename(file.path)}`;
      return this.imageRepo.create({
        product_id: productId,
        image_url: relPath,
        sort_order: nextOrder + i,
      });
    });

    return this.imageRepo.save(images);
  }

  async removeImage(productId: number, imageId: number): Promise<{ deleted: boolean }> {
    const image = await this.imageRepo.findOne({
      where: { id: imageId, product_id: productId },
    });
    if (!image) throw new NotFoundException('Ảnh không tồn tại');

    // Xoá file vật lý
    const abs = path.join(
      process.cwd(),
      'picture',
      'shop_product_images',
      String(productId),
      path.basename(image.image_url),
    );
    if (fs.existsSync(abs)) fs.unlinkSync(abs);

    await this.imageRepo.delete(imageId);
    return { deleted: true };
  }

  async getImages(productId: number): Promise<ProductImage[]> {
    await this.findOne(productId); // verify exists
    return this.imageRepo.find({
      where: { product_id: productId },
      order: { sort_order: 'ASC' },
    });
  }

  /* ─── Helper ─── */
  private productImageDir(productId: number): string {
    return path.join(process.cwd(), 'picture', 'shop_product_images', String(productId));
  }
}
