import {
  Body,
  Controller,
  Get,
  Patch,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@shared/guards/roles.guard';
import { Roles } from '@shared/decorators/roles.decorator';
import { User } from '@features/users/entities/user.entity';
import { SettingsService } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  /** Thông tin cửa hàng & phí vận chuyển — không cần đăng nhập */
  @Get('public')
  getPublic() {
    return this.settingsService.getPublic();
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  getAll() {
    return this.settingsService.getAll();
  }

  /** Body: { [setting_key]: value } — chỉ gửi các key cần đổi */
  @Patch()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(
    @Request() req: { user: User },
    @Body() body: Record<string, unknown>,
  ) {
    return this.settingsService.update(body, req.user.id);
  }
}
