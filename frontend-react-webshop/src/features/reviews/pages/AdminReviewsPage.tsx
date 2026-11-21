import { useState } from 'react';
import { Link } from 'react-router';
import { App, Button, Input, Modal, Popconfirm, Segmented, Select, Space, Switch, Table, Tag, Tooltip } from 'antd';
import { DeleteOutlined, MessageOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { PageLayout } from '@shared/components/PageLayout';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';
import {
  useAdminReviews,
  useSetReviewVisibility,
  useReplyReview,
  useRemoveReviewReply,
  useDeleteReview,
} from '../hooks/useReviews';
import { StarRating } from '../components/StarRating';
import type { AdminReview } from '../types/reviews.types';

const PAGE_SIZE = 20;

export function AdminReviewsPage() {
  const { message } = App.useApp();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'visible' | 'hidden'>('all');
  const [rating, setRating] = useState<number | undefined>();
  const { data, isLoading, isFetching } = useAdminReviews({
    page,
    limit: PAGE_SIZE,
    search: search || undefined,
    status: status === 'all' ? undefined : status,
    rating,
  });
  const setVisibility = useSetReviewVisibility();
  const deleteReview = useDeleteReview();

  const [replying, setReplying] = useState<AdminReview | null>(null);

  const columns: ColumnsType<AdminReview> = [
    {
      title: 'Sản phẩm', width: 220,
      render: (_, r) =>
        r.product ? (
          <Link
            to={`${ROUTES.PRODUCT_DETAIL.replace(':id', String(r.product.id))}#reviews`}
            target="_blank"
            className="text-sm text-slate-700 hover:text-blue-600 line-clamp-2"
          >
            {r.product.name}
          </Link>
        ) : '—',
    },
    {
      title: 'Khách hàng', width: 170,
      render: (_, r) => (
        <div>
          <div className="text-sm font-medium text-slate-800">{r.author.name}</div>
          <div className="text-xs text-slate-400 truncate">{r.customer_email}</div>
        </div>
      ),
    },
    {
      title: 'Đánh giá',
      render: (_, r) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <StarRating value={r.rating} size={12} />
            <span className="text-xs text-slate-400">{new Date(r.created_at).toLocaleDateString('vi-VN')}</span>
          </div>
          {r.title && <div className="text-sm font-semibold text-slate-800">{r.title}</div>}
          <div className="text-sm text-slate-600 line-clamp-3 whitespace-pre-line">{r.content}</div>
          {r.response && (
            <div className="text-xs text-blue-700 bg-blue-50 rounded px-2 py-1 line-clamp-2">
              <MessageOutlined /> {r.response.text}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Hiển thị', dataIndex: 'is_approved', width: 90, align: 'center',
      render: (v: boolean, r) => (
        <Tooltip title={v ? 'Đang hiển thị — tắt để ẩn' : 'Đã ẩn — bật để hiển thị'}>
          <Switch
            size="small"
            checked={v}
            loading={setVisibility.isPending && setVisibility.variables?.id === r.id}
            onChange={(checked) =>
              setVisibility.mutate(
                { id: r.id, is_approved: checked },
                { onError: (e) => message.error(getApiErrorMessage(e)) },
              )
            }
          />
        </Tooltip>
      ),
    },
    {
      title: 'Hành động', width: 110, align: 'center',
      render: (_, r) => (
        <Space>
          <Tooltip title={r.response ? 'Sửa phản hồi' : 'Phản hồi'}>
            <Button size="small" icon={<MessageOutlined />} onClick={() => setReplying(r)} />
          </Tooltip>
          <Popconfirm
            title="Xoá đánh giá?"
            description="Không thể khôi phục. Có thể ẩn thay vì xoá."
            okText="Xoá"
            cancelText="Huỷ"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              deleteReview.mutate(r.id, {
                onSuccess: () => message.success('Đã xoá đánh giá'),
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
    <PageLayout title="Đánh giá sản phẩm" subtitle="Duyệt, phản hồi và ẩn đánh giá của khách hàng">
      <div className="flex flex-wrap items-center gap-3">
        <Input.Search
          allowClear
          placeholder="Tìm sản phẩm, khách hàng, nội dung..."
          onSearch={(v) => { setSearch(v.trim()); setPage(1); }}
          style={{ maxWidth: 320 }}
        />
        <Segmented
          value={status}
          onChange={(v) => { setStatus(v as typeof status); setPage(1); }}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'visible', label: 'Đang hiển thị' },
            { value: 'hidden', label: 'Đã ẩn' },
          ]}
        />
        <Select
          allowClear
          placeholder="Số sao"
          value={rating}
          onChange={(v) => { setRating(v); setPage(1); }}
          style={{ width: 120 }}
          options={[5, 4, 3, 2, 1].map((s) => ({ value: s, label: `${s} sao` }))}
        />
      </div>

      <Table<AdminReview>
        rowKey="id"
        columns={columns}
        dataSource={data?.items ?? []}
        loading={isLoading || isFetching}
        scroll={{ x: 900 }}
        rowClassName={(r) => (r.is_approved ? '' : 'opacity-60')}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          onChange: setPage,
          showTotal: (t) => `Tổng ${t} đánh giá`,
        }}
        className="rounded-2xl border border-slate-100 shadow-sm overflow-hidden"
      />

      <ReplyModal review={replying} onClose={() => setReplying(null)} />
    </PageLayout>
  );
}

function ReplyModal({ review, onClose }: { review: AdminReview | null; onClose: () => void }) {
  const { message } = App.useApp();
  const [text, setText] = useState('');
  const reply = useReplyReview();
  const removeReply = useRemoveReviewReply();

  const submit = () => {
    if (!review || text.trim().length < 2) return;
    reply.mutate(
      { id: review.id, text: text.trim() },
      {
        onSuccess: () => {
          message.success('Đã gửi phản hồi');
          onClose();
        },
        onError: (e) => message.error(getApiErrorMessage(e)),
      },
    );
  };

  return (
    <Modal
      title={review?.response ? 'Sửa phản hồi' : 'Phản hồi đánh giá'}
      open={!!review}
      onCancel={onClose}
      afterOpenChange={(visible) => visible && setText(review?.response?.text ?? '')}
      footer={
        <div className="flex justify-between">
          <div>
            {review?.response && (
              <Popconfirm
                title="Xoá phản hồi?"
                okText="Xoá"
                cancelText="Huỷ"
                onConfirm={() =>
                  removeReply.mutate(review.id, {
                    onSuccess: () => {
                      message.success('Đã xoá phản hồi');
                      onClose();
                    },
                  })
                }
              >
                <Button danger loading={removeReply.isPending}>Xoá phản hồi</Button>
              </Popconfirm>
            )}
          </div>
          <Space>
            <Button onClick={onClose}>Huỷ</Button>
            <Button type="primary" loading={reply.isPending} disabled={text.trim().length < 2} onClick={submit}>
              Gửi phản hồi
            </Button>
          </Space>
        </div>
      }
    >
      {review && (
        <div className="bg-slate-50 rounded-lg p-3 mb-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-semibold">{review.author.name}</span>
            <StarRating value={review.rating} size={11} />
            {!review.is_approved && <Tag>Đã ẩn</Tag>}
          </div>
          <p className="text-sm text-slate-600 whitespace-pre-line m-0">{review.content}</p>
        </div>
      )}
      <Input.TextArea
        rows={4}
        maxLength={2000}
        showCount
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Cảm ơn bạn đã tin tưởng sản phẩm của cửa hàng..."
      />
    </Modal>
  );
}
