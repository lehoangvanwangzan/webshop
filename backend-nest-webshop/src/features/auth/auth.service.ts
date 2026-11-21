import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { MailService } from '@core/mail/mail.service';
import { layout, button, esc } from '@core/mail/mail-templates';
import { SettingsService } from '@features/settings/settings.service';
import * as bcrypt from 'bcrypt';
import { UsersService } from '@features/users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { User } from '@features/users/entities/user.entity';

const RESET_TOKEN_TTL = '30m';
const INVALID_RESET_LINK = 'Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu link mới.';

export interface AuthPayload {
  access_token: string;
  user: Omit<User, 'password'>;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly mailService: MailService,
    private readonly settingsService: SettingsService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthPayload> {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const hashed = await bcrypt.hash(dto.password, 10);
    const user = await this.usersService.create({
      full_name: dto.full_name,
      email: dto.email,
      password: hashed,
      phone: dto.phone,
      role: 'customer',
    });

    return this.buildTokenResponse(user);
  }

  async login(dto: LoginDto): Promise<AuthPayload> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    const isMatch = await bcrypt.compare(dto.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    if (!user.is_active) {
      throw new UnauthorizedException('Tài khoản đã bị khóa');
    }

    return this.buildTokenResponse(user);
  }

  /**
   * Gửi link đặt lại mật khẩu. Luôn trả cùng một thông báo dù email có tồn tại hay không
   * (không để lộ email nào đã đăng ký).
   */
  async forgotPassword(email: string) {
    const found = await this.usersService.findByEmail(email);
    if (found && found.is_active) {
      // Ký bằng secret + hash mật khẩu hiện tại → đổi mật khẩu xong link cũ tự vô hiệu (dùng 1 lần)
      const token = this.jwtService.sign(
        { sub: found.id, purpose: 'reset-password' },
        { secret: this.resetSecret(found.password), expiresIn: RESET_TOKEN_TTL },
      );
      const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173').replace(/\/$/, '');
      const link = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
      const store = await this.settingsService.getAll();

      this.mailService.sendInBackground({
        to: found.email,
        subject: `[${store.store_name}] Đặt lại mật khẩu`,
        html: layout(
          store,
          'Đặt lại mật khẩu',
          `<p>Xin chào ${esc(found.full_name)},</p>
           <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <b>${esc(found.email)}</b>.</p>
           ${button(link, 'Đặt lại mật khẩu')}
           <p style="color:#6b7280;font-size:13px">Link có hiệu lực trong 30 phút và chỉ dùng được một lần.
           Nếu bạn không yêu cầu, hãy bỏ qua email này — mật khẩu của bạn không thay đổi.</p>`,
        ),
        text: `Đặt lại mật khẩu cho ${found.email}: ${link} (hiệu lực 30 phút)`,
      });
    }
    return { message: 'Nếu email đã đăng ký, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư.' };
  }

  async resetPassword(token: string, newPassword: string) {
    const decoded = this.jwtService.decode<{ sub?: number; purpose?: string } | null>(token);
    if (!decoded?.sub || decoded.purpose !== 'reset-password') throw new BadRequestException(INVALID_RESET_LINK);

    const user = await this.usersService.findByIdWithPassword(decoded.sub);
    if (!user || !user.is_active) throw new BadRequestException(INVALID_RESET_LINK);
    try {
      this.jwtService.verify(token, { secret: this.resetSecret(user.password) });
    } catch {
      throw new BadRequestException(INVALID_RESET_LINK);
    }

    await this.usersService.setPasswordHash(user.id, await bcrypt.hash(newPassword, 10));
    return { message: 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.' };
  }

  private resetSecret(passwordHash: string) {
    return `${this.config.getOrThrow<string>('JWT_SECRET')}:${passwordHash}`;
  }

  private buildTokenResponse(user: User): AuthPayload {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const token = this.jwtService.sign(payload);

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password: _pw, ...safeUser } = user;

    return {
      access_token: token,
      user: safeUser as Omit<User, 'password'>,
    };
  }
}
