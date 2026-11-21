import {
  Controller,
  Get,
  Patch,
  Delete,
  Body,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '@features/auth/guards/jwt-auth.guard';
import { User } from '@features/users/entities/user.entity';
import { avatarUploadOptions } from '@features/users/utils/avatar-upload';
import { ProfileService } from './profile.service';
import {
  UpdateProfileDto,
  ChangeOwnPasswordDto,
} from './dto/update-profile.dto';

type AuthRequest = { user: User };

@Controller('profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  getProfile(@Request() req: AuthRequest) {
    return this.profileService.getProfile(req.user.id);
  }

  @Patch()
  updateProfile(@Request() req: AuthRequest, @Body() dto: UpdateProfileDto) {
    return this.profileService.updateProfile(req.user.id, dto);
  }

  @Patch('password')
  changePassword(
    @Request() req: AuthRequest,
    @Body() dto: ChangeOwnPasswordDto,
  ) {
    return this.profileService.changePassword(req.user.id, dto);
  }

  @Patch('avatar')
  @UseInterceptors(FileInterceptor('avatar', avatarUploadOptions))
  updateAvatar(
    @Request() req: AuthRequest,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn file ảnh');
    return this.profileService.updateAvatar(
      req.user.id,
      `/picture/user/${file.filename}`,
    );
  }

  @Delete('avatar')
  removeAvatar(@Request() req: AuthRequest) {
    return this.profileService.removeAvatar(req.user.id);
  }
}
