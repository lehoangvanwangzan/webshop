import { useState } from 'react';
import { Link } from 'react-router';
import dayjs, { type Dayjs } from 'dayjs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, DatePicker, Drawer, Input, InputNumber, Segmented, Space, Spin, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PageLayout } from '@shared/components/PageLayout';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { formatDateTime, formatPrice } from '@features/orders/constants/orderStatus';
import { resolveProductImageUrl } from '@features/products/api/products.api';
import { ROUTES } from '@routes/routes';
import { quotesApi } from '../api/quotes.api';
import { QUOTE_STATUS_COLOR, type AdminQuoteRow, type Quote } from '../types/quotes.types';

const moneyFormatter = (v?: number | string) => (v || v === 0 ? Number(v).toLocaleString('vi-VN') : '');
const moneyParser = (v?: string) => Number((v ?? '').replace(/\D/g, ''));

export function AdminQuotesPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('pending');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['admin-quotes', page, status, search],
    queryFn: () => quotesApi.adminList({ page, status: status === 'all' ? undefined : status, search: search || undefined }),
  });

  const columns: ColumnsType<AdminQuoteRow> = [
    {
      title: 'Báo giá', width: 180,
      render: (_, q) => (
        <div>
          <div className="font-mono font-semibold text-slate-800">{q.quote_number}</div>
          <div className="text-xs text-slate-400">{formatDateTime(q.created_at)}</div>
        </div>
      ),
    },
    {
      title: 'Khách hàng',
      render: (_, q) => (
        <div>
          <div className="text-sm font-medium text-slate-800">{q.company_name || q.contact_name}</div>
          <div className="text-xs text-slate-400">
            {q.company_name ? `${q.contact_name} · ` : ''}{q.phone} · {q.email}
          </div>
        </div>
      ),
    },
    { title: 'SP', dataIndex: 'item_count', width: 60, align: 'center' },
    {
      title: 'Giá trị', width: 150, align: 'right',
      render: (_, q) => (q.status === 'pending' ? <span className="text-slate-400">—</span> : formatPrice(q.subtotal)),
    },
    {
      title: 'Trạng thái', width: 150, align: 'center',
      render: (_, q) => <Tag color={QUOTE_STATUS_COLOR[q.is_expired ? 'expired' : q.status]}>{q.status_label}</Tag>,
    },
    {
      title: '', width: 110, align: 'center',
      render: (_, q) => (
        <Button size="small" type={q.status === 'pending' ? 'primary' : 'default'} onClick={() => setOpenId(q.id)}>
          {q.status === 'pending' ? 'Lập báo giá' : 'Chi tiết'}
        </Button>
      ),
    },
  ];

  return (
    <PageLayout title="Yêu cầu báo giá" subtitle="Báo giá cho khách doanh nghiệp / dự án — khách nhận email và đặt hàng theo giá đã báo">
      <div className="flex flex-wrap gap-3 items-center">
        <Segmented
          value={status}
          onChange={(v) => { setStatus(String(v)); setPage(1); }}
          options={[
            { value: 'pending', label: 'Chờ báo giá' },
            { value: 'quoted', label: 'Đã báo giá' },
            { value: 'ordered', label: 'Đã đặt hàng' },
            { value: 'rejected', label: 'Từ chối' },
            { value: 'all', label: 'Tất cả' },
          ]}
        />
        <Input.Search
          allowClear
          placeholder="Mã, tên, công ty, email, SĐT"
          onSearch={(v) => { setSearch(v.trim()); setPage(1); }}
          style={{ maxWidth: 300 }}
        />
      </div>

      <Table<AdminQuoteRow>
        rowKey="id"
        columns={columns}
        dataSource={data?.items ?? []}
        loading={isLoading || isFetching}
        scroll={{ x: 850 }}
        pagination={{
          current: page,
          pageSize: 20,
          total: data?.total ?? 0,
          onChange: setPage,
          showTotal: (t) => `Tổng ${t} yêu cầu`,
        }}
        className="rounded-2xl border border-slate-100 shadow-sm overflow-hidden"
      />

      <QuoteDrawer id={openId} onClose={() => setOpenId(null)} />
    </PageLayout>
  );
}

function QuoteDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data: quote, isLoading } = useQuery({
    queryKey: ['admin-quote', id],
    queryFn: () => quotesApi.adminFindOne(id!),
    enabled: id != null,
  });

  return (
    <Drawer
      open={id != null}
      onClose={onClose}
      width={760}
      title={quote ? `Báo giá ${quote.quote_number}` : 'Báo giá'}
      destroyOnHidden
    >
      {isLoading || !quote ? (
        <div className="py-16 flex justify-center"><Spin /></div>
      ) : (
        <QuoteEditor key={`${quote.id}-${quote.quoted_at ?? ''}-${quote.status}`} quote={quote} onDone={onClose} />
      )}
    </Drawer>
  );
}

function QuoteEditor({ quote, onDone }: { quote: Quote; onDone: () => void }) {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const editable = quote.status !== 'ordered';
  const [prices, setPrices] = useState<Record<number, number | null>>(() =>
    Object.fromEntries(quote.items.map((i) => [i.id, i.unit_price ?? i.product?.list_price ?? null])),
  );
  const [validUntil, setValidUntil] = useState<Dayjs | null>(
    quote.valid_until ? dayjs(quote.valid_until) : dayjs().add(7, 'day'),
  );
  const [adminNote, setAdminNote] = useState(quote.admin_note ?? '');

  const total = quote.items.reduce((s, i) => s + (prices[i.id] ?? 0) * i.quantity, 0);
  const listTotal = quote.items.reduce((s, i) => s + (i.product?.list_price ?? 0) * i.quantity, 0);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-quotes'] });
    qc.invalidateQueries({ queryKey: ['admin-quote', quote.id] });
  };

  const send = useMutation({
    mutationFn: () =>
      quotesApi.send(quote.id!, {
        prices: quote.items.map((i) => ({ item_id: i.id, unit_price: prices[i.id] ?? 0 })),
        valid_until: validUntil!.format('YYYY-MM-DD'),
        admin_note: adminNote.trim() || undefined,
      }),
    onSuccess: () => {
      message.success(`Đã gửi báo giá tới ${quote.email}`);
      refresh();
      onDone();
    },
    onError: (e) => message.error(getApiErrorMessage(e)),
  });

  const reject = useMutation({
    mutationFn: (reason: string) => quotesApi.reject(quote.id!, reason),
    onSuccess: () => {
      message.success('Đã từ chối yêu cầu');
      refresh();
      onDone();
    },
    onError: (e) => message.error(getApiErrorMessage(e)),
  });

  const submit = () => {
    if (quote.items.some((i) => prices[i.id] == null)) return message.warning('Nhập đủ đơn giá cho mọi sản phẩm');
    if (!validUntil) return message.warning('Chọn ngày hết hiệu lực');
    send.mutate();
  };

  const askReject = () => {
    let reason = '';
    modal.confirm({
      title: `Từ chối yêu cầu ${quote.quote_number}?`,
      content: (
        <Input.TextArea rows={3} maxLength={2000} className="mt-2" placeholder="Lý do (lưu nội bộ, không gửi email)" onChange={(e) => (reason = e.target.value)} />
      ),
      okText: 'Từ chối',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: () => reject.mutateAsync(reason),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Tag color={QUOTE_STATUS_COLOR[quote.status]}>{quote.status_label}</Tag>
        <span className="text-xs text-slate-500">Gửi lúc {formatDateTime(quote.created_at)}</span>
        {quote.quoted_at && <span className="text-xs text-slate-500">· Báo giá lúc {formatDateTime(quote.quoted_at)}</span>}
        <a href={ROUTES.QUOTE_VIEW.replace(':token', quote.access_token)} target="_blank" rel="noreferrer" className="text-xs ml-auto">
          Xem trang khách ↗
        </a>
      </div>

      <section className="rounded-xl bg-slate-50 p-4 text-sm grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <div className="font-semibold text-slate-800">{quote.contact_name}</div>
          <div className="text-slate-600">{quote.phone} · {quote.email}</div>
        </div>
        {(quote.company_name || quote.tax_code) && (
          <div>
            <div className="font-semibold text-slate-800">{quote.company_name}</div>
            {quote.tax_code && <div className="text-slate-600">MST: {quote.tax_code}</div>}
          </div>
        )}
        {quote.note && <p className="sm:col-span-2 whitespace-pre-line text-slate-600 m-0">{quote.note}</p>}
      </section>

      {quote.order_id && (
        <p className="text-sm m-0">
          Khách đã đặt hàng: <Link to={ROUTES.ADMIN_ORDERS}>đơn #{quote.order_id}</Link>
        </p>
      )}

      <section aria-label="Đơn giá">
        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
          {quote.items.map((item) => {
            const p = item.product;
            const lowStock = p?.stock != null && p.stock < item.quantity;
            return (
              <div key={item.id} className="p-3 flex gap-3 items-start">
                <img
                  src={p?.image_url ? resolveProductImageUrl(p.image_url) : '/placeholder.png'}
                  alt=""
                  className="w-12 h-12 object-contain rounded border border-slate-100 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800 line-clamp-2">{p?.name ?? `#${item.product_id}`}</div>
                  <div className="text-xs text-slate-500">
                    {p?.sku} · SL <b>{item.quantity}</b> · Giá niêm yết {p?.list_price != null ? formatPrice(p.list_price) : '—'} ·{' '}
                    <span className={lowStock ? 'text-red-600 font-semibold' : ''}>Tồn {p?.stock ?? 0}</span>
                  </div>
                  {item.note && <div className="text-xs text-slate-500 italic">Ghi chú: {item.note}</div>}
                </div>
                <div className="text-right shrink-0">
                  <InputNumber<number>
                    min={0}
                    step={10000}
                    value={prices[item.id]}
                    disabled={!editable}
                    onChange={(v) => setPrices((s) => ({ ...s, [item.id]: v }))}
                    formatter={moneyFormatter}
                    parser={moneyParser}
                    addonAfter="đ"
                    style={{ width: 170 }}
                    aria-label={`Đơn giá ${p?.name ?? ''}`}
                  />
                  <div className="text-xs text-slate-500 mt-1">= {formatPrice((prices[item.id] ?? 0) * item.quantity)}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-6 mt-3 text-sm">
          {listTotal > 0 && total < listTotal && (
            <span className="text-green-600">Giảm {Math.round((1 - total / listTotal) * 100)}% so với giá niêm yết</span>
          )}
          <span>Tạm tính: <b className="text-base">{formatPrice(total)}</b></span>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-3">
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Hiệu lực đến hết ngày</span>
          <DatePicker
            value={validUntil}
            onChange={setValidUntil}
            format="DD/MM/YYYY"
            disabled={!editable}
            disabledDate={(d) => d.isBefore(dayjs(), 'day')}
            className="w-full"
          />
        </label>
        <label className="block">
          <span className="block text-xs text-slate-600 mb-1">Ghi chú / điều khoản gửi khách</span>
          <Input.TextArea
            rows={3}
            maxLength={2000}
            value={adminNote}
            disabled={!editable}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder="VD: Giá đã gồm VAT. Giao hàng trong 3–5 ngày. Miễn phí cấu hình."
          />
        </label>
      </section>

      {editable && (
        <Space wrap>
          <Button type="primary" onClick={submit} loading={send.isPending}>
            {quote.status === 'pending' ? 'Gửi báo giá cho khách' : 'Cập nhật & gửi lại'}
          </Button>
          {quote.status !== 'rejected' && (
            <Button danger onClick={askReject} loading={reject.isPending}>Từ chối</Button>
          )}
        </Space>
      )}
    </div>
  );
}
