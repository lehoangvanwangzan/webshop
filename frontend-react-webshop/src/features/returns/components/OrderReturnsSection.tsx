import { useState } from 'react';
import { App, Button, Checkbox, Form, Input, InputNumber, Modal, Select, Tag } from 'antd';
import { RollbackOutlined } from '@ant-design/icons';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { formatDateTime, formatPrice } from '@features/orders/constants/orderStatus';
import type { Order } from '@features/orders/types/orders.types';
import { useOrderReturns, useReturnReasons, useCreateReturn } from '../hooks/useReturns';
import { RETURN_STATUS_COLOR } from '../constants/returnStatus';

/** Trang chi tiết đơn của khách: danh sách yêu cầu đổi trả + nút tạo yêu cầu mới */
export function OrderReturnsSection({ order }: { order: Order }) {
  const enabled = order.status === 'delivered' || order.status === 'refunded';
  const { data } = useOrderReturns(order.id, enabled);
  const [open, setOpen] = useState(false);

  if (!enabled || !data) return null;
  const { eligibility, items: requests } = data;
  if (requests.length === 0 && !eligibility?.can_request) return null;

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-semibold text-gray-800 m-0">Đổi trả hàng</h2>
        {eligibility?.can_request && (
          <Button icon={<RollbackOutlined />} onClick={() => setOpen(true)}>
            Yêu cầu đổi trả
          </Button>
        )}
      </div>
      {eligibility?.can_request && eligibility.deadline && (
        <p className="text-xs text-gray-400 mb-3">Hạn gửi yêu cầu: {formatDateTime(eligibility.deadline)}</p>
      )}

      <div className="space-y-3">
        {requests.map((r) => (
          <div key={r.id} className="border border-gray-100 rounded-lg p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-gray-500">Yêu cầu #{r.id} · {formatDateTime(r.requested_date)}</span>
              <Tag color={RETURN_STATUS_COLOR[r.status]} className="m-0">{r.status_label}</Tag>
            </div>
            <p className="text-gray-700 mt-2">Lý do: {r.reason}</p>
            <ul className="mt-1 text-gray-600 list-disc pl-5">
              {r.items.map((i) => (
                <li key={i.id}>{i.product_name} × {i.quantity}</li>
              ))}
            </ul>
            {r.notes && <p className="text-gray-500 mt-1 whitespace-pre-line">{r.notes}</p>}
            {r.refund && (
              <p className="text-green-600 mt-2">
                Đã hoàn {formatPrice(r.refund.amount)} · {r.refund.method_label}
                {r.refund.transaction_id ? ` · Mã GD ${r.refund.transaction_id}` : ''}
              </p>
            )}
          </div>
        ))}
      </div>

      <ReturnRequestModal order={order} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

interface FormValues {
  return_reason_id: number;
  notes?: string;
  selected: Record<number, boolean>;
  quantities: Record<number, number>;
}

function ReturnRequestModal({ order, open, onClose }: { order: Order; open: boolean; onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const { data: reasons = [] } = useReturnReasons(open);
  const createReturn = useCreateReturn(order.id);

  const onFinish = (values: FormValues) => {
    const items = order.items
      .filter((i) => values.selected?.[i.id])
      .map((i) => ({ order_item_id: i.id, quantity: values.quantities?.[i.id] ?? 1 }));
    if (items.length === 0) {
      message.warning('Vui lòng chọn ít nhất 1 sản phẩm cần đổi trả');
      return;
    }
    createReturn.mutate(
      { order_id: order.id, return_reason_id: values.return_reason_id, notes: values.notes?.trim(), items },
      {
        onSuccess: () => {
          message.success('Đã gửi yêu cầu đổi trả. Cửa hàng sẽ liên hệ với bạn sớm.');
          form.resetFields();
          onClose();
        },
        onError: (err) => message.error(getApiErrorMessage(err)),
      },
    );
  };

  return (
    <Modal
      title={`Yêu cầu đổi trả — đơn ${order.order_number}`}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Gửi yêu cầu"
      confirmLoading={createReturn.isPending}
      destroyOnHidden
      width={600}
    >
      <Form form={form} layout="vertical" onFinish={onFinish} className="mt-4">
        <p className="text-sm font-medium text-gray-700 mb-2">Sản phẩm cần đổi trả</p>
        <div className="space-y-2 mb-4">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 border border-gray-100 rounded-lg p-2">
              <Form.Item name={['selected', item.id]} valuePropName="checked" noStyle>
                <Checkbox />
              </Form.Item>
              <span className="flex-1 min-w-0 text-sm text-gray-700 line-clamp-2">{item.product_name}</span>
              <Form.Item name={['quantities', item.id]} initialValue={1} noStyle>
                <InputNumber min={1} max={item.quantity} precision={0} size="small" style={{ width: 70 }} />
              </Form.Item>
              <span className="text-xs text-gray-400 whitespace-nowrap">/ {item.quantity}</span>
            </div>
          ))}
        </div>
        <Form.Item name="return_reason_id" label="Lý do" rules={[{ required: true, message: 'Vui lòng chọn lý do' }]}>
          <Select placeholder="Chọn lý do..." options={reasons.map((r) => ({ value: r.id, label: r.reason_name }))} />
        </Form.Item>
        <Form.Item name="notes" label="Mô tả chi tiết (tuỳ chọn)">
          <Input.TextArea rows={3} maxLength={1000} showCount placeholder="Mô tả lỗi / tình trạng sản phẩm..." />
        </Form.Item>
        <p className="text-xs text-gray-400">
          Số tiền hoàn dự kiến bằng giá sản phẩm lúc mua. Cửa hàng sẽ xác nhận và hướng dẫn gửi hàng về.
        </p>
      </Form>
    </Modal>
  );
}
