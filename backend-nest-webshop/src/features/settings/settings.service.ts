import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemSetting } from './entities/system-setting.entity';
import {
  SETTING_DEFS,
  SETTING_KEYS,
  SettingKey,
  SettingsMap,
} from './settings.constants';

const MAX_STRING_LENGTH = 2000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class SettingsService {
  /** Cache trong bộ nhớ — cấu hình được đọc ở mỗi lần tính phí ship, xoá khi admin cập nhật */
  private cache: SettingsMap | null = null;

  constructor(
    @InjectRepository(SystemSetting)
    private readonly settingRepo: Repository<SystemSetting>,
  ) {}

  async getAll(): Promise<SettingsMap> {
    if (this.cache) return this.cache;

    const rows = await this.settingRepo.find();
    const values = Object.fromEntries(
      SETTING_KEYS.map((k) => [k, SETTING_DEFS[k].default]),
    ) as Record<SettingKey, string | number | boolean>;
    for (const row of rows) {
      const key = row.setting_key as SettingKey;
      if (key in SETTING_DEFS) values[key] = this.parse(key, row.setting_value);
    }
    this.cache = values as SettingsMap;
    return this.cache;
  }

  async get<K extends SettingKey>(key: K): Promise<SettingsMap[K]> {
    return (await this.getAll())[key];
  }

  async getPublic(): Promise<Partial<SettingsMap>> {
    const all = await this.getAll();
    return Object.fromEntries(
      SETTING_KEYS.filter((k) => SETTING_DEFS[k].public).map((k) => [
        k,
        all[k],
      ]),
    );
  }

  /** Phí ship theo cấu hình hiện tại */
  async calcShippingFee(subtotal: number): Promise<number> {
    const { shipping_fee, free_shipping_threshold } = await this.getAll();
    return free_shipping_threshold > 0 && subtotal >= free_shipping_threshold
      ? 0
      : shipping_fee;
  }

  async update(
    changes: Record<string, unknown>,
    userId: number,
  ): Promise<SettingsMap> {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
      throw new BadRequestException('Dữ liệu không hợp lệ');
    }

    const entries = Object.entries(changes).map(([key, value]) => {
      if (!(key in SETTING_DEFS))
        throw new BadRequestException(`Cấu hình "${key}" không tồn tại`);
      return [
        key as SettingKey,
        this.validate(key as SettingKey, value),
      ] as const;
    });

    for (const [key, value] of entries) {
      await this.settingRepo.upsert(
        {
          setting_key: key,
          setting_value: String(value),
          data_type: SETTING_DEFS[key].type,
          description: SETTING_DEFS[key].description,
          updated_by: userId,
          // Cột do Prisma tạo không có DEFAULT → phải truyền giá trị khi insert
          updated_at: new Date(),
        },
        ['setting_key'],
      );
    }

    this.cache = null;
    return this.getAll();
  }

  private parse(key: SettingKey, raw: string): string | number | boolean {
    switch (SETTING_DEFS[key].type) {
      case 'number': {
        const n = Number(raw);
        return Number.isFinite(n) ? n : SETTING_DEFS[key].default;
      }
      case 'boolean':
        return raw === 'true' || raw === '1';
      default:
        return raw;
    }
  }

  private validate(key: SettingKey, value: unknown): string | number | boolean {
    const def = SETTING_DEFS[key];
    switch (def.type) {
      case 'number':
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
          throw new BadRequestException(
            `"${def.description}" phải là số không âm`,
          );
        }
        return Math.round(value);
      case 'boolean':
        if (typeof value !== 'boolean')
          throw new BadRequestException(
            `"${def.description}" phải là true/false`,
          );
        return value;
      default: {
        if (typeof value !== 'string')
          throw new BadRequestException(`"${def.description}" phải là chuỗi`);
        const v = value.trim();
        if (v.length > MAX_STRING_LENGTH)
          throw new BadRequestException(`"${def.description}" quá dài`);
        if (
          (key === 'store_email' || key === 'admin_notify_email') &&
          v &&
          !EMAIL_RE.test(v)
        ) {
          throw new BadRequestException(
            `"${def.description}" không phải email hợp lệ`,
          );
        }
        return v;
      }
    }
  }
}
