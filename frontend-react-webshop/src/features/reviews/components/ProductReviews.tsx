import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { App, Avatar, Button, Empty, Form, Input, Modal, Pagination, Popconfirm, Rate, Spin, Tooltip } from 'antd';
import { BadgeCheck, MessageSquareReply } from 'lucide-react';
import { useAuthStore } from '@features/auth/stores/auth.store';
import { resolveAvatarUrl } from '@features/users/api/users.api';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';
import { useProductReviews, useMyReviewStatus, useUpsertReview, useDeleteMyReview } from '../hooks/useReviews';
import { StarRating } from './StarRating';
import type { Review, ReviewPayload, RatingSummary } from '../types/reviews.types';

const RATE_LABELS = ['Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Tuyệt vời'];

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

/** Khu vực "Đánh giá khách hàng" trên trang chi tiết sản phẩm */
export function ProductReviews({ productId }: { productId: number }) {
  const [page, setPage] = useState(1);
  const [ratingFilter, setRatingFilter] = useState<number | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const isAuthenticated = useAuthStore((s) => !!s.user);
  const location = useLocation();

  const { data, isLoading, isFetching } = useProductReviews(productId, { page, rating: ratingFilter });
  const { data: myStatus } = useMyReviewStatus(productId);
  const summary = data?.summary;
  const myReview = myStatus?.review ?? null;

  const filterBy = (star: number | undefined) => {
    setRatingFilter((cur) => (cur === star ? undefined : star));
    setPage(1);
  };

  const writeButton = !isAuthenticated ? (
    <Link
      to={ROUTES.LOGIN}
      state={{ from: location.pathname }}
      className="text-blue-600 text-sm font-bold border border-blue-600 px-4 py-1.5 rounded-lg hover:bg-blue-50 transition-all"
    >
      Đăng nhập để đánh giá
    </Link>
  ) : myReview || myStatus?.can_review ? (
    <button
      onClick={() => setFormOpen(true)}
      className="text-blue-600 text-sm font-bold border border-blue-600 px-4 py-1.5 rounded-lg hover:bg-blue-50 transition-all"
    >
      {myReview ? 'Sửa đánh giá của bạn' : 'Viết đánh giá'}
    </button>
  ) : (
    <Tooltip title={myStatus?.reason}>
      <span className="text-gray-400 text-sm font-bold border border-gray-200 px-4 py-1.5 rounded-lg cursor-not-allowed">
        Viết đánh giá
      </span>
    </Tooltip>
  );

  return (
    <section id="reviews" className="bg-white rounded-2xl p-6 md:p-8 shadow-sm border border-gray-100 scroll-mt-40">
      <div className="border-b border-gray-100 pb-4 mb-6 flex flex-wrap gap-3 justify-between items-center">
        <h2 className="text-xl font-bold text-gray-900 uppercase tracking-tight">Đánh giá khách hàng</h2>
        {writeButton}
      </div>

      {isLoading ? (
        <div className="py-10 flex justify-center"><Spin /></div>
      ) : !summary || summary.total_reviews === 0 ? (
        <Empty description="Chưa có đánh giá nào cho sản phẩm này" className="py-6" />
      ) : (
        <>
          <SummaryBlock summary={summary} activeStar={ratingFilter} onFilter={filterBy} />

          {ratingFilter && (
            <p className="text-sm text-gray-500 mb-4">
              Đang lọc đánh giá {ratingFilter} sao ·{' '}
              <button className="text-blue-600 hover:underline" onClick={() => filterBy(undefined)}>Xem tất cả</button>
            </p>
          )}

          <div className={`space-y-6 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            {(data?.items ?? []).length === 0 ? (
              <p className="text-sm text-gray-400 py-4">Không có đánh giá {ratingFilter} sao.</p>
            ) : (
              data!.items.map((r) => <ReviewItem key={r.id} review={r} isMine={r.id === myReview?.id} />)
            )}
          </div>

          {data && data.totalPages > 1 && (
            <div className="flex justify-center mt-6">
              <Pagination current={page} pageSize={data.limit} total={data.total} onChange={setPage} showSizeChanger={false} />
            </div>
          )}
        </>
      )}

      {isAuthenticated && (
        <ReviewFormModal
          productId={productId}
          open={formOpen}
          existing={myReview}
          onClose={() => setFormOpen(false)}
        />
      )}
    </section>
  );
}

function SummaryBlock({
  summary,
  activeStar,
  onFilter,
}: {
  summary: RatingSummary;
  activeStar?: number;
  onFilter: (star: number) => void;
}) {
  const counts: Record<number, number> = {
    5: summary.rating_5_count,
    4: summary.rating_4_count,
    3: summary.rating_3_count,
    2: summary.rating_2_count,
    1: summary.rating_1_count,
  };
  return (
    <div className="flex flex-col md:flex-row gap-8 items-center bg-gray-50 p-6 rounded-xl mb-8">
      <div className="text-center px-6 md:border-r border-gray-200">
        <div className="text-5xl font-black text-gray-900">{summary.average_rating.toFixed(1)}</div>
        <div className="my-2"><StarRating value={summary.average_rating} size={16} /></div>
        <div className="text-[10px] text-gray-400 font-bold uppercase">{summary.total_reviews} đánh giá</div>
      </div>
      <div className="flex-1 w-full space-y-1">
        {[5, 4, 3, 2, 1].map((star) => {
          const pct = summary.total_reviews ? Math.round((counts[star] / summary.total_reviews) * 100) : 0;
          return (
            <button
              key={star}
              type="button"
              onClick={() => onFilter(star)}
              disabled={counts[star] === 0}
              className={`w-full flex items-center gap-3 text-xs rounded px-1 py-1 transition-colors disabled:cursor-default ${
                activeStar === star ? 'bg-yellow-50' : 'enabled:hover:bg-gray-100'
              }`}
            >
              <span className="w-3 font-bold">{star}</span>
              <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-yellow-400" style={{ width: `${pct}%` }} />
              </div>
              <span className="text-gray-400 w-16 text-right">{counts[star]} ({pct}%)</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReviewItem({ review, isMine }: { review: Review; isMine: boolean }) {
  const avatar = resolveAvatarUrl(review.author.avatar_url ?? undefined);
  const initials = review.author.name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <div className="pb-6 border-b border-gray-100 last:border-b-0">
      <div className="flex items-center gap-3 mb-2">
        <Avatar src={avatar} className="!bg-blue-100 !text-blue-600 font-bold">{initials}</Avatar>
        <div className="min-w-0">
          <div className="font-bold text-sm flex items-center gap-2 flex-wrap">
            {review.author.name}
            {isMine && <span className="text-[10px] font-semibold bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded">Của bạn</span>}
            {review.verified_purchase && (
              <span className="text-[11px] font-medium text-green-600 inline-flex items-center gap-0.5">
                <BadgeCheck size={12} /> Đã mua hàng
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <StarRating value={review.rating} size={11} />
            <span className="text-[11px] text-gray-400">{formatDate(review.created_at)}</span>
          </div>
        </div>
      </div>
      {review.title && <p className="text-sm font-semibold text-gray-800 mb-1">{review.title}</p>}
      {review.content && <p className="text-sm text-gray-600 whitespace-pre-line">{review.content}</p>}
      {review.response && (
        <div className="mt-3 ml-4 pl-3 border-l-2 border-blue-200 bg-blue-50/50 rounded-r-lg p-3">
          <div className="text-xs font-semibold text-blue-700 flex items-center gap-1 mb-1">
            <MessageSquareReply size={12} /> Phản hồi từ cửa hàng · {formatDate(review.response.date)}
          </div>
          <p className="text-sm text-gray-700 whitespace-pre-line">{review.response.text}</p>
        </div>
      )}
    </div>
  );
}

function ReviewFormModal({
  productId,
  open,
  existing,
  onClose,
}: {
  productId: number;
  open: boolean;
  existing: Review | null;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ReviewPayload>();
  const upsert = useUpsertReview(productId);
  const remove = useDeleteMyReview(productId);
  const rating = Form.useWatch('rating', form);

  const onFinish = (values: ReviewPayload) => {
    upsert.mutate(
      { rating: values.rating, title: values.title?.trim() || undefined, content: values.content.trim() },
      {
        onSuccess: () => {
          message.success(existing ? 'Đã cập nhật đánh giá' : 'Cảm ơn bạn đã đánh giá!');
          onClose();
        },
        onError: (err) => message.error(getApiErrorMessage(err)),
      },
    );
  };

  return (
    <Modal
      title={existing ? 'Sửa đánh giá của bạn' : 'Viết đánh giá'}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (visible) {
          form.setFieldsValue(
            existing
              ? { rating: existing.rating, title: existing.title ?? '', content: existing.content ?? '' }
              : { rating: 5, title: '', content: '' },
          );
        }
      }}
      footer={
        <div className="flex justify-between">
          <div>
            {existing && (
              <Popconfirm
                title="Xoá đánh giá của bạn?"
                okText="Xoá"
                cancelText="Huỷ"
                okButtonProps={{ danger: true }}
                onConfirm={() =>
                  remove.mutate(undefined, {
                    onSuccess: () => {
                      message.success('Đã xoá đánh giá');
                      onClose();
                    },
                    onError: (err) => message.error(getApiErrorMessage(err)),
                  })
                }
              >
                <Button danger loading={remove.isPending}>Xoá</Button>
              </Popconfirm>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={onClose}>Huỷ</Button>
            <Button type="primary" loading={upsert.isPending} onClick={() => form.submit()}>
              {existing ? 'Lưu' : 'Gửi đánh giá'}
            </Button>
          </div>
        </div>
      }
    >
      <Form form={form} layout="vertical" onFinish={onFinish} className="mt-4">
        <Form.Item name="rating" label="Chất lượng sản phẩm" rules={[{ required: true, message: 'Vui lòng chọn số sao' }]}>
          <Rate />
        </Form.Item>
        {rating ? <p className="-mt-4 mb-4 text-sm text-yellow-600 font-medium">{RATE_LABELS[rating - 1]}</p> : null}
        <Form.Item name="title" label="Tiêu đề (tuỳ chọn)">
          <Input maxLength={255} placeholder="VD: Sóng mạnh, dễ cài đặt" />
        </Form.Item>
        <Form.Item
          name="content"
          label="Nội dung"
          rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập nội dung' },
            { min: 10, message: 'Tối thiểu 10 ký tự' },
          ]}
        >
          <Input.TextArea rows={4} maxLength={2000} showCount placeholder="Chia sẻ trải nghiệm của bạn về sản phẩm..." />
        </Form.Item>
      </Form>
    </Modal>
  );
}
