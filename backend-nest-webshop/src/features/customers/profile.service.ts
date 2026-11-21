import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '@features/users/entities/user.entity';
import { deleteOldFile } from '@features/users/utils/avatar-upload';
import { Customer } from './entities/customer.entity';
import { CustomersService } from './customers.service';
import {
  UpdateProfileDto,
  ChangeOwnPasswordDto,
} from './dto/update-profile.dto';

/** Hồ sơ của chính user đang đăng nhập (thông tin tài khoản + địa chỉ giao hàng mặc định) */
@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    private readonly customersService: CustomersService,
  ) {}

  async getProfile(userId: number) {
    const [user, customer] = await Promise.all([
      this.userRepo.findOneOrFail({ where: { id: userId } }),
      this.customersService.findOrCreateByUserId(userId),
    ]);
    return {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      phone: user.phone,
      avatar_url: user.avatar_url,
      role: user.role,
      created_at: user.created_at,
      date_of_birth: customer.date_of_birth,
      gender: customer.gender,
      address: customer.address,
      ward: customer.ward,
      district: customer.district,
      city: customer.city,
      total_orders: customer.total_orders,
      total_spent: Number(customer.total_spent),
    };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const { full_name, phone, ...customerFields } = dto;

    if (full_name !== undefined || phone !== undefined) {
      await this.userRepo.update(userId, {
        ...(full_name !== undefined && { full_name: full_name.trim() }),
        ...(phone !== undefined && { phone }),
      });
    }

    const customer = await this.customersService.findOrCreateByUserId(userId);
    const changes = Object.fromEntries(
      Object.entries(customerFields).filter(([, v]) => v !== undefined),
    ) as Partial<Customer>;
    if (Object.keys(changes).length > 0) {
      await this.customerRepo.update(customer.id, changes);
    }

    return this.getProfile(userId);
  }

  async changePassword(userId: number, dto: ChangeOwnPasswordDto) {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.id = :id', { id: userId })
      .getOneOrFail();

    if (!(await bcrypt.compare(dto.current_password, user.password))) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }
    if (dto.current_password === dto.new_password) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    await this.userRepo.update(userId, {
      password: await bcrypt.hash(dto.new_password, 10),
    });
    return { success: true };
  }

  async updateAvatar(userId: number, avatarUrl: string) {
    const user = await this.userRepo.findOneOrFail({ where: { id: userId } });
    deleteOldFile(user.avatar_url);
    await this.userRepo.update(userId, { avatar_url: avatarUrl });
    return { avatar_url: avatarUrl };
  }

  async removeAvatar(userId: number) {
    const user = await this.userRepo.findOneOrFail({ where: { id: userId } });
    deleteOldFile(user.avatar_url);
    await this.userRepo.update(userId, { avatar_url: null });
    return { avatar_url: null };
  }
}
