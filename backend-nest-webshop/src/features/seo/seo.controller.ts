import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { ProductsService } from '@features/products/products.service';
import { CategoriesService } from '@features/categories/categories.service';

const xmlEscape = (s: string) =>
  s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

/**
 * sitemap.xml cho Google — nằm ngoài tiền tố /api/v1 (xem main.ts).
 * Link trỏ về website (FRONTEND_URL), không phải về API.
 */
@Controller()
export class SeoController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly categoriesService: CategoriesService,
    private readonly config: ConfigService,
  ) {}

  /** @Res(): trả XML thô, bỏ qua TransformInterceptor (vốn bọc thành { success, data }) */
  @Get('sitemap.xml')
  async sitemap(@Res() res: Response) {
    const site = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173').replace(/\/$/, '');
    const [products, categories] = await Promise.all([
      this.productsService.findForSitemap(),
      this.categoriesService.findAllTree(),
    ]);

    const urls: { loc: string; lastmod?: Date; priority: string }[] = [
      { loc: `${site}/`, priority: '1.0' },
      { loc: `${site}/products`, priority: '0.8' },
      ...categories.flatMap((c) => [
        { loc: `${site}/products?category=${c.slug}`, priority: '0.7' },
        ...(c.children ?? [])
          .filter((ch) => ch.is_active)
          .map((ch) => ({ loc: `${site}/products?category=${ch.slug}`, priority: '0.6' })),
      ]),
      ...products.map((p) => ({ loc: `${site}/products/${p.slug}`, lastmod: p.updated_at, priority: '0.9' })),
    ];

    const body = urls
      .map(
        (u) =>
          `  <url><loc>${xmlEscape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${u.priority}</priority></url>`,
      )
      .join('\n');
    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=3600')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
  }
}
