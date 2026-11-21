import { useEffect } from 'react';
import { Form, Input, Modal, Select } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { adminOrdersApi } from '../api/orders.api';

export interface ShipOrderValues {
  shipping_provider_id: number;
  tracking_number?: string;
}

/** Chọn đơn vị vận chuyển + mã vận đơn khi chuyển đơn sang "Đang giao" */
export function ShipOrderModal({
  open,
  loading,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (values: ShipOrderValues) => void;
}) {
  const [form] = Form.useForm<ShipOrderValues>();
  const { data: providers = [], isLoading } = useQuery({
    queryKey: ['shipping-providers'],
    queryFn: adminOrdersApi.shippingProviders,
    enabled: open,
    staleTime: 10 * 60 * 1000,
  });
  const providerId = Form.useWatch('shipping_provider_id', form);
  const isSelfDelivery = providers.find((p) => p.id === providerId)?.provider_code === 'self';

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  return (
    <Modal
      title="Giao cho vận chuyển"
      open={open}
      onCancel={onCancel}
      onOk={() => form.submit()}
      okText="Xác nhận giao hàng"
      confirmLoading={loading}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={onSubmit} className="mt-4">
        <Form.Item
          name="shipping_provider_id"
          label="Đơn vị vận chuyển"
          rules={[{ required: true, message: 'Vui lòng chọn đơn vị vận chuyển' }]}
        >
          <Select
            loading={isLoading}
            placeholder="Chọn đơn vị..."
            options={providers.map((p) => ({ value: p.id, label: p.provider_name }))}
          />
        </Form.Item>
        <Form.Item
          name="tracking_number"
          label="Mã vận đơn"
          rules={[{ required: !isSelfDelivery, whitespace: true, message: 'Vui lòng nhập mã vận đơn' }]}
          extra={isSelfDelivery ? 'Shop tự giao: để trống sẽ tự tạo mã theo mã đơn hàng' : 'Khách sẽ thấy mã này trong đơn hàng và email'}
        >
          <Input maxLength={100} placeholder="VD: GHN123456789" className="font-mono" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
