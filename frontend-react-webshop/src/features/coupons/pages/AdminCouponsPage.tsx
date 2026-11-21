import { useState } from 'react';
import {
  Table, Button, Space, Tag, Popconfirm, App, Modal, Form, Input,
  InputNumber, Switch, Radio, Segmented, Tooltip,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CopyOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { PageLayout } from '@shared/components/PageLayout';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { formatVnd } from '@features/products/utils/price';
import { useCoupons, useCreateCoupon, useUpdateCoupon, useDeleteCoupon } from '../hooks/useCoupons';
import type { Coupon, CouponPayload, CouponStatusFilter, DiscountType } from '../types/coupons.types';

const PAGE_SIZE = 20;

interface CouponFormValues {
  coupon_code: string;
  discount_type: DiscountType;
  discount_value: number;
  max_discount_amount?: number | null;
  min_purchase_amount?: number | null;
  max_usage_count?: number | null;
  /** "YYYY-MM-DDTHH:mm" (input datetime-local) */
  validity_start?: string;
  validity_end?: string;
  is_active: boolean;
}

const moneyFormatter = (v?: number | string) => (v || v === 0 ? Number(v).toLocaleString('vi-VN') : '');
const moneyParser = (v?: string) => Number((v ?? '').replace(/\D/g, ''));

/** ISO → giá trị cho input datetime-local (giờ địa phương) */
const toLocalInput = (iso: string | null) => {
  if (!iso) return undefined;
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v?: string) => (v ? new Date(v).toISOString() : null);
const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : null;

/** Trạng thái hiển thị theo thời điểm hiện tại */
function couponState(c: Coupon): { label: string; color: string } {
  const now = Date.now();
  if (!c.is_active) return { label: 'Đã tắt', color: 'default' };
  if (c.validity_end && new Date(c.validity_end).getTime() < now) return { label: 'Hết hạn', color: 'red' };
  if (c.max_usage_count != null && c.current_usage_count >= c.max_usage_count) return { label: 'Hết lượt', color: 'orange' };
  if (c.validity_start && new Date(c.validity_start).getTime() > now) return { label: 'Chưa bắt đầu', color: 'blue' };
  return { label: 'Đang áp dụng', color: 'green' };
}

export function AdminCouponsPage() {
  const { message } = App.useApp();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CouponStatusFilter | 'all'>('all');
  const { data, isLoading, isFetching } = useCoupons({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    status: status === 'all' ? undefined : status,
  });
  const createCoupon = useCreateCoupon();
  const updateCoupon = useUpdateCoupon();
  const deleteCoupon = useDeleteCoupon();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form] = Form.useForm<CouponFormValues>();
  const discountType = Form.useWatch('discount_type', form);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ discount_type: 'percentage', is_active: true });
    setModalOpen(true);
  };

  const openEdit = (c: Coupon) => {
    setEditing(c);
    form.setFieldsValue({
      coupon_code: c.coupon_code,
      discount_type: c.discount_type,
      discount_value: c.discount_value,
      max_discount_amount: c.max_discount_amount,
      min_purchase_amount: c.min_purchase_amount,
      max_usage_count: c.max_usage_count,
      validity_start: toLocalInput(c.validity_start),
      validity_end: toLocalInput(c.validity_end),
      is_active: c.is_active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (values: CouponFormValues) => {
    const payload: CouponPayload = {
      coupon_code: values.coupon_code.trim().toUpperCase(),
      discount_type: values.discount_type,
      discount_value: values.discount_value,
      max_discount_amount: values.discount_type === 'percentage' ? values.max_discount_amount || null : null,
      min_purchase_amount: values.min_purchase_amount || null,
      max_usage_count: values.max_usage_count || null,
      validity_start: fromLocalInput(values.validity_start),
      validity_end: fromLocalInput(values.validity_end),
      is_active: values.is_active,
    };
    try {
      if (editing) {
        await updateCoupon.mutateAsync({ id: editing.id, payload });
        message.success('Đã cập nhật mã giảm giá');
      } else {
        await createCoupon.mutateAsync(payload);
        message.success('Đã tạo mã giảm giá');
      }
      setModalOpen(false);
    } catch (e) {
      message.error(getApiErrorMessage(e));
    }
  };

  const columns: ColumnsType<Coupon> = [
    {
      title: 'Mã', dataIndex: 'coupon_code', width: 160,
      render: (code: string) => (
        <Space size={4}>
          <code className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">{code}</code>
          <Tooltip title="Sao chép">
            <Button
              type="text"
              size="small"
              icon={<CopyOutlined />}
              onClick={() => navigator.clipboard?.writeText(code).then(() => message.success(`Đã sao chép ${code}`))}
            />
          </Tooltip>
        </Space>
      ),
    },
    { title: 'Ưu đãi', dataIndex: 'description', render: (d: string) => <span className="text-sm">{d}</span> },
    {
      title: 'Đã dùng', width: 110, align: 'center',
      render: (_, c) => (
        <span className="text-sm">
          {c.current_usage_count}
          <span className="text-slate-400"> / {c.max_usage_count ?? '∞'}</span>
        </span>
      ),
    },
    {
      title: 'Thời gian', width: 190,
      render: (_, c) => {
        const start = formatDate(c.validity_start);
        const end = formatDate(c.validity_end);
        if (!start && !end) return <span className="text-xs text-slate-400">Không giới hạn</span>;
        return (
          <div className="text-xs text-slate-600 leading-5">
            {start && <div>Từ: {start}</div>}
            {end && <div>Đến: {end}</div>}
          </div>
        );
      },
    },
    {
      title: 'Trạng thái', width: 130, align: 'center',
      render: (_, c) => {
        const s = couponState(c);
        return <Tag color={s.color}>{s.label}</Tag>;
      },
    },
    {
      title: 'Bật', dataIndex: 'is_active', width: 70, align: 'center',
      render: (v: boolean, c) => (
        <Switch
          size="small"
          checked={v}
          loading={updateCoupon.isPending && updateCoupon.variables?.id === c.id}
          onChange={(checked) =>
            updateCoupon.mutate(
              { id: c.id, payload: { is_active: checked } },
              { onError: (e) => message.error(getApiErrorMessage(e)) },
            )
          }
        />
      ),
    },
    {
      title: 'Hành động', width: 100, align: 'center',
      render: (_, c) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(c)} />
          <Popconfirm
            title="Xoá mã giảm giá?"
            description={c.current_usage_count > 0 ? 'Mã đã có đơn sử dụng — nên tắt thay vì xoá.' : undefined}
            okText="Xoá"
            cancelText="Huỷ"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              deleteCoupon.mutate(c.id, {
                onSuccess: () => message.success('Đã xoá'),
                onError: (e) => message.error(getApiErrorMessage(e)),
              })
            }
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <PageLayout
      title="Mã giảm giá"
      subtitle="Tạo và quản lý mã khuyến mãi cho khách hàng"
      action={<Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Tạo mã</Button>}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Input.Search
          allowClear
          placeholder="Tìm theo mã..."
          onSearch={(v) => { setSearch(v.trim()); setPage(1); }}
          style={{ maxWidth: 280 }}
        />
        <Segmented
          value={status}
          onChange={(v) => { setStatus(v as typeof status); setPage(1); }}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'active', label: 'Đang áp dụng' },
            { value: 'expired', label: 'Hết hạn / hết lượt' },
            { value: 'inactive', label: 'Đã tắt' },
          ]}
        />
      </div>

      <Table<Coupon>
        rowKey="id"
        columns={columns}
        dataSource={data?.items ?? []}
        loading={isLoading || isFetching}
        scroll={{ x: 900 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          onChange: setPage,
          showTotal: (t) => `Tổng ${t} mã`,
        }}
        className="rounded-2xl border border-slate-100 shadow-sm overflow-hidden"
      />

      <Modal
        title={editing ? `Sửa mã ${editing.coupon_code}` : 'Tạo mã giảm giá'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okText={editing ? 'Lưu' : 'Tạo mã'}
        confirmLoading={createCoupon.isPending || updateCoupon.isPending}
        width={560}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} style={{ marginTop: 16 }}>
          <Form.Item
            label="Mã giảm giá"
            name="coupon_code"
            normalize={(v: string) => v?.toUpperCase().replace(/\s/g, '')}
            rules={[
              { required: true, message: 'Nhập mã' },
              { min: 3, message: 'Tối thiểu 3 ký tự' },
              { pattern: /^[A-Z0-9_-]+$/, message: 'Chỉ gồm chữ không dấu, số, "-" và "_"' },
            ]}
            extra={editing && editing.current_usage_count > 0 ? 'Mã đã có người dùng nên không đổi được tên mã' : undefined}
          >
            <Input
              maxLength={50}
              placeholder="VD: SALE10"
              disabled={!!editing && editing.current_usage_count > 0}
              className="font-mono"
            />
          </Form.Item>

          <Form.Item label="Loại giảm giá" name="discount_type">
            <Radio.Group
              optionType="button"
              options={[
                { value: 'percentage', label: 'Theo %' },
                { value: 'fixed_amount', label: 'Số tiền cố định' },
              ]}
            />
          </Form.Item>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <Form.Item
              label={discountType === 'percentage' ? 'Giảm (%)' : 'Số tiền giảm (₫)'}
              name="discount_value"
              rules={[
                { required: true, message: 'Nhập giá trị giảm' },
                ...(discountType === 'percentage'
                  ? [{ type: 'number' as const, min: 1, max: 100, message: 'Từ 1 đến 100%' }]
                  : [{ type: 'number' as const, min: 1, message: 'Lớn hơn 0' }]),
              ]}
            >
              {discountType === 'percentage' ? (
                <InputNumber<number> min={1} max={100} addonAfter="%" style={{ width: '100%' }} />
              ) : (
                <InputNumber<number> min={1} step={10000} formatter={moneyFormatter} parser={moneyParser} style={{ width: '100%' }} />
              )}
            </Form.Item>
            {discountType === 'percentage' && (
              <Form.Item label="Giảm tối đa (₫)" name="max_discount_amount" extra="Bỏ trống = không giới hạn">
                <InputNumber<number> min={0} step={10000} formatter={moneyFormatter} parser={moneyParser} style={{ width: '100%' }} />
              </Form.Item>
            )}
            <Form.Item label="Đơn tối thiểu (₫)" name="min_purchase_amount" extra="Tính trên tạm tính, chưa gồm phí ship">
              <InputNumber<number> min={0} step={100000} formatter={moneyFormatter} parser={moneyParser} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="Số lượt dùng tối đa" name="max_usage_count" extra="Bỏ trống = không giới hạn">
              <InputNumber<number> min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="Bắt đầu" name="validity_start">
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item
              label="Kết thúc"
              name="validity_end"
              dependencies={['validity_start']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_, value) => {
                    const start = getFieldValue('validity_start');
                    return !value || !start || value > start
                      ? Promise.resolve()
                      : Promise.reject(new Error('Phải sau thời điểm bắt đầu'));
                  },
                }),
              ]}
            >
              <Input type="datetime-local" />
            </Form.Item>
          </div>

          <Form.Item label="Kích hoạt" name="is_active" valuePropName="checked">
            <Switch />
          </Form.Item>

          {editing && (
            <p className="text-xs text-slate-400">
              Đã dùng {editing.current_usage_count} lượt · tổng giảm hiển thị trong chi tiết từng đơn hàng.
              {editing.discount_type === 'fixed_amount' && ` Giảm ${formatVnd(editing.discount_value)} mỗi đơn.`}
            </p>
          )}
        </Form>
      </Modal>
    </PageLayout>
  );
}
