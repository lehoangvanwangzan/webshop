import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  /** Bản text thuần cho client không hiển thị HTML */
  text?: string;
}

/**
 * Gửi email qua SMTP (cấu hình SMTP_* trong .env).
 * Chưa cấu hình SMTP → chỉ ghi nội dung ra log để vẫn thử được trên máy dev.
 * Không bao giờ ném lỗi: gửi mail thất bại không được làm hỏng nghiệp vụ chính (đặt hàng...).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const port = Number(config.get<string>('SMTP_PORT', '587'));
    this.from =
      config.get<string>('SMTP_FROM') ||
      config.get<string>('SMTP_USER') ||
      'no-reply@localhost';
    this.transporter = host
      ? nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: config.get<string>('SMTP_USER')
            ? {
                user: config.get<string>('SMTP_USER'),
                pass: config.get<string>('SMTP_PASS'),
              }
            : undefined,
        })
      : null;
    if (!this.transporter) {
      this.logger.warn(
        'Chưa cấu hình SMTP_HOST — email sẽ chỉ được ghi ra log',
      );
    }
  }

  get isConfigured() {
    return !!this.transporter;
  }

  async send(message: MailMessage): Promise<boolean> {
    if (!this.transporter) {
      this.logger.log(
        `[EMAIL - chưa gửi vì thiếu SMTP] To: ${message.to} | ${message.subject}\n${message.text ?? stripHtml(message.html)}`,
      );
      return false;
    }
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
      this.logger.log(`Đã gửi email "${message.subject}" tới ${message.to}`);
      return true;
    } catch (err) {
      this.logger.error(
        `Gửi email tới ${message.to} thất bại: ${(err as Error).message}`,
      );
      return false;
    }
  }

  /** Gửi nền, không chờ — dùng sau khi nghiệp vụ chính đã xong */
  sendInBackground(message: MailMessage) {
    void this.send(message);
  }
}

const stripHtml = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
