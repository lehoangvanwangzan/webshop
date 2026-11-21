import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

export type SettingDataType = 'string' | 'number' | 'boolean' | 'json';

/**
 * Cấu hình hệ thống dạng key-value (bảng do Prisma tạo).
 * synchronize: false — giữ nguyên FK updated_by → shop_users như schema hiện có.
 */
@Entity({ name: 'shop_system_settings', synchronize: false })
export class SystemSetting {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  setting_key: string;

  /** Luôn lưu dạng chuỗi, ép kiểu theo data_type khi đọc */
  @Column({ type: 'longtext' })
  setting_value: string;

  @Column({ type: 'enum', enum: ['string', 'number', 'boolean', 'json'] })
  data_type: SettingDataType;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'int', nullable: true })
  updated_by: number | null;

  @UpdateDateColumn({
    type: 'datetime',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updated_at: Date;
}
