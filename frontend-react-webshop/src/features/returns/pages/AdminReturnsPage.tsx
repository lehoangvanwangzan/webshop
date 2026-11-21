import { useState } from 'react';
import { App, Button, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PageLayout } from '@shared/components/PageLayout';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { formatDateTime, formatPrice } from '@features/orders/constants/orderStatus';
import { useAdminReturns, useReturnAction } from '../hooks/useReturns';
import { RETURN_STATUS_COLOR } from '../constants/returnStatus';
import type { RefundPayload, ReturnRequest, ReturnStatus } from '../types/returns.types';

const moneyFormatter = (v?: number | string) => (v || v === 0 ? Number(v).toLocaleString('vi-VN') : '');
const moneyParser = (v?: string) => Number((v ?? '').replace(/\D/g, ''));

export function AdminReturnsPage() {
  const { message, modal } = App.useApp();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ReturnStatus | 'all'>('pending');
  const { data, isLoading, isFetching } = useAdminReturns({ page, status: status === 'all' ? undefined : status });
  const action = useReturnAction();
  const [refunding, setRefunding] = useState<ReturnRequest | null>(null);

  const run = (a: Parameters<typeof action.mutate>[0], success: string) =>
    action.mutate(a, {
      onSuccess: () => message.success(success),
      onError: (e) => message.error(getApiErrorMessage(e)),
    });

  const askReject = (r: ReturnRequest) => {
    let reason = '';
    modal.confirm({
      title: `Từ chối yêu cầu #${r.id}?`,
      content: (
        <Input.TextArea
          rows={3}
          maxLength={500}
          placeholder="Lý do từ chối (khách sẽ nhận được qua email)"
          onChange={(e) => (reason = e.target.value)}
          className="mt-2"
        />
      ),
      okText: 'Từ chối',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: () => {
        if (reason.trim().length < 3) {
          message.warning('Vui lòng nhập lý do từ chối');
          return Promise.reject();
        }
        run({ type: 'reject', id: r.id, reason: reason.trim() }, 'Đã từ chối yêu cầu');
      },
    });
  };

  const columns: ColumnsType<ReturnRequest> = [
    {
      title: 'Yêu cầu', width: 170,
      render: (_, r) => (
        <div>
          <div className="font-semibold text-slate-800">#{r.id} · {r.order_number}</div>
          <div className="text-xs text-slate-400">{formatDateTime(r.requested_date)}</div>
        </div>
      ),
    },
    {
      title: 'Khách hàng', width: 180,
      render: (_, r) => (
        <div>
          <div className="text-sm font-medium text-slate-800">{r.customer?.full_name}</div>
          <div className="text-xs text-slate-400">{r.customer?.phone ?? r.customer?.email}</div>
        </div>
      ),
    },
    {
      title: 'Sản phẩm & lý do',
      render: (_, r) => (
        <div className="text-sm">
          {r.items.map((i) => (
            <div key={i.id} className="text-slate-700">{i.product_name} × {i.quantity}</div>
          ))}
          <div className="text-xs text-slate-500 mt-1">Lý do: {r.reason}</div>
          {r.notes && <div className="text-xs text-slate-400 whitespace-pre-line line-clamp-3">{r.notes}</div>}
        </div>
      ),
    },
    {
      title: 'Hoàn tiền', width: 150, align: 'right',
      render: (_, r) =>
        r.refund ? (
          <div className="text-sm">
            <div className="font-semibold text-green-600">{formatPrice(r.refund.amount)}</div>
            <div className="text-xs text-slate-400">{r.refund.method_label}</div>
          </div>
        ) : (
          <span className="text-sm text-slate-500">{formatPrice(r.total_refundable)}</span>
        ),
    },
    {
      title: 'Trạng thái', width: 170, align: 'center',
      render: (_, r) => <Tag color={RETURN_STATUS_COLOR[r.status]}>{r.status_label}</Tag>,
    },
    {
      title: 'Xử lý', width: 220, align: 'center',
      render: (_, r) => (
        <Space wrap>
          {r.status === 'pending' && (
            <Popconfirm title="Duyệt yêu cầu đổi trả?" okText="Duyệt" cancelText="Huỷ" onConfirm={() => run({ type: 'approve', id: r.id }, 'Đã duyệt')}>
              <Button size="small" type="primary">Duyệt</Button>
            </Popconfirm>
          )}
          {r.status === 'approved' && (
            <Popconfirm
              title="Xác nhận đã nhận hàng trả về?"
              description="Sản phẩm không hư hỏng sẽ được cộng lại tồn kho."
              okText="Đã nhận"
              cancelText="Huỷ"
              onConfirm={() => run({ type: 'receive', id: r.id }, 'Đã nhận hàng, tồn kho đã cập nhật')}
            >
              <Button size="small">Đã nhận hàng</Button>
            </Popconfirm>
          )}
          {(r.status === 'approved' || r.status === 'received') && (
            <Button size="small" type="primary" onClick={() => setRefunding(r)}>Hoàn tiền</Button>
          )}
          {(r.status === 'pending' || r.status === 'approved') && (
            <Button size="small" danger onClick={() => askReject(r)}>Từ chối</Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <PageLayout title="Đổi trả & hoàn tiền" subtitle="Xử lý yêu cầu đổi trả của khách hàng">
      <Segmented
        value={status}
        onChange={(v) => { setStatus(v as typeof status); setPage(1); }}
        options={[
          { value: 'pending', label: 'Chờ duyệt' },
          { value: 'approved', label: 'Đã duyệt' },
          { value: 'received', label: 'Đã nhận hàng' },
          { value: 'refunded', label: 'Đã hoàn tiền' },
          { value: 'rejected', label: 'Từ chối' },
          { value: 'all', label: 'Tất cả' },
        ]}
      />

      <Table<ReturnRequest>
        rowKey="id"
        columns={columns}
        dataSource={data?.items ?? []}
        loading={isLoading || isFetching || action.isPending}
        scroll={{ x: 1000 }}
        pagination={{
          current: page,
          pageSize: 20,
          total: data?.total ?? 0,
          onChange: setPage,
          showTotal: (t) => `Tổng ${t} yêu cầu`,
        }}
        className="rounded-2xl border border-slate-100 shadow-sm overflow-hidden"
      />

      <RefundModal
        request={refunding}
        loading={action.isPending}
        onClose={() => setRefunding(null)}
        onSubmit={(payload) =>
          refunding &&
          action.mutate(
            { type: 'refund', id: refunding.id, payload },
            {
              onSuccess: () => {
                message.success('Đã ghi nhận hoàn tiền');
                setRefunding(null);
              },
              onError: (e) => message.error(getApiErrorMessage(e)),
            },
          )
        }
      />
    </PageLayout>
  );
}

function RefundModal({
  request,
  loading,
  onClose,
  onSubmit,
}: {
  request: ReturnRequest | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: RefundPayload) => void;
}) {
  const [form] = Form.useForm<RefundPayload>();
  return (
    <Modal
      title={request ? `Hoàn tiền yêu cầu #${request.id}` : 'Hoàn tiền'}
      open={!!request}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Xác nhận đã hoàn tiền"
      confirmLoading={loading}
      destroyOnHidden
      afterOpenChange={(visible) =>
        visible && request && form.setFieldsValue({ refund_amount: request.total_refundable, refund_method: 'bank_transfer' })
      }
    >
      <p className="text-sm text-slate-500 mb-4">
        Ghi nhận khoản hoàn tiền đã thực hiện (chuyển khoản / hoàn qua cổng thanh toán). Tối đa{' '}
        {request && formatPrice(request.total_refundable)}.
      </p>
      <Form form={form} layout="vertical" onFinish={onSubmit}>
        <Form.Item name="refund_amount" label="Số tiền hoàn (₫)" rules={[{ required: true, message: 'Nhập số tiền' }]}>
          <InputNumber<number>
            min={0}
            max={request?.total_refundable}
            formatter={moneyFormatter}
            parser={moneyParser}
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item name="refund_method" label="Hình thức" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'bank_transfer', label: 'Chuyển khoản ngân hàng' },
              { value: 'original_payment', label: 'Hoàn về phương thức thanh toán ban đầu' },
              { value: 'store_credit', label: 'Tín dụng mua hàng' },
            ]}
          />
        </Form.Item>
        <Form.Item name="transaction_id" label="Mã giao dịch (tuỳ chọn)">
          <Input maxLength={100} placeholder="VD: FT2611031234" />
        </Form.Item>
        <Form.Item name="notes" label="Ghi chú (tuỳ chọn)">
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
