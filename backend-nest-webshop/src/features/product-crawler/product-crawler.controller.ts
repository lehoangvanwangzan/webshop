import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { ProductCrawlerService } from './product-crawler.service';
import { CrawlerImportDto, CrawlerPreviewDto, CrawlerSourceQueryDto, CrawlerThumbnailsDto } from './dto/crawler.dto';

/**
 * Cào dữ liệu sản phẩm từ trang hãng sản xuất.
 * Giao diện nhập từng sản phẩm một (mỗi request 1 sản phẩm) để hiện tiến độ và không bị timeout.
 */
@Controller('admin/product-crawler')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class ProductCrawlerController {
  constructor(private readonly crawler: ProductCrawlerService) {}

  @Get('sources')
  sources() {
    return this.crawler.listSources();
  }

  @Get('products')
  list(@Query() q: CrawlerSourceQueryDto) {
    return this.crawler.list(q.source, !!q.refresh);
  }

  /** Ảnh đại diện của các model (lấy từ trang sản phẩm, có bộ nhớ đệm) */
  @Post('thumbnails')
  @HttpCode(HttpStatus.OK)
  thumbnails(@Body() dto: CrawlerThumbnailsDto) {
    return this.crawler.thumbnails(dto.source, dto.urls);
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: CrawlerPreviewDto) {
    return this.crawler.preview(dto.source, dto.url);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  importOne(@Body() dto: CrawlerImportDto) {
    return this.crawler.importOne(dto);
  }
}
