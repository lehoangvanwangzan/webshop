import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { SettingsService } from './settings.service';
import { SystemSetting } from './entities/system-setting.entity';

const serviceWith = (rows: Partial<SystemSetting>[] = []) => {
  const repo = {
    find: jest.fn().mockResolvedValue(rows),
    upsert: jest.fn().mockResolvedValue(undefined),
  };
  return {
    service: new SettingsService(repo as unknown as Repository<SystemSetting>),
    repo,
  };
};

describe('SettingsService', () => {
  it('dùng giá trị mặc định khi DB chưa có cấu hình', async () => {
    const { service } = serviceWith();
    await expect(service.get('shipping_fee')).resolves.toBe(30_000);
    await expect(service.get('free_shipping_threshold')).resolves.toBe(
      2_000_000,
    );
  });

  it('ép kiểu giá trị lưu dạng chuỗi trong DB', async () => {
    const { service } = serviceWith([
      { setting_key: 'shipping_fee', setting_value: '25000' },
      { setting_key: 'notify_order_email', setting_value: 'false' },
    ]);
    const all = await service.getAll();
    expect(all.shipping_fee).toBe(25_000);
    expect(all.notify_order_email).toBe(false);
  });

  describe('calcShippingFee', () => {
    it('miễn phí khi đơn đạt ngưỡng, tính phí khi chưa đạt', async () => {
      const { service } = serviceWith();
      await expect(service.calcShippingFee(2_000_000)).resolves.toBe(0);
      await expect(service.calcShippingFee(1_999_999)).resolves.toBe(30_000);
    });

    it('ngưỡng = 0 nghĩa là luôn tính phí', async () => {
      const { service } = serviceWith([
        { setting_key: 'free_shipping_threshold', setting_value: '0' },
      ]);
      await expect(service.calcShippingFee(50_000_000)).resolves.toBe(30_000);
    });
  });

  it('chỉ trả cấu hình public cho khách (không lộ email quản trị)', async () => {
    const { service } = serviceWith();
    const pub = await service.getPublic();
    expect(pub).toHaveProperty('store_name');
    expect(pub).not.toHaveProperty('admin_notify_email');
  });

  describe('update', () => {
    it('từ chối key không tồn tại và giá trị sai kiểu', async () => {
      const { service } = serviceWith();
      await expect(service.update({ hacked: 1 }, 1)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.update({ shipping_fee: -1 }, 1)).rejects.toThrow(
        /không âm/,
      );
      await expect(service.update({ store_email: 'abc' }, 1)).rejects.toThrow(
        /email/,
      );
    });

    it('lưu dạng chuỗi và làm mới cache', async () => {
      const { service, repo } = serviceWith();
      await service.getAll();
      await service.update({ shipping_fee: 15_000.4 }, 7);
      expect(repo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          setting_key: 'shipping_fee',
          setting_value: '15000',
          updated_by: 7,
        }),
        ['setting_key'],
      );
      expect(repo.find).toHaveBeenCalledTimes(2); // cache đã bị xoá → đọc lại DB
    });
  });
});
