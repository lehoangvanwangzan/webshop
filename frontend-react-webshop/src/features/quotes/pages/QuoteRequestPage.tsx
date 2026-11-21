import { useState } from 'react';
import { Link } from 'react-router';
import { App, Breadcrumb, Button, Empty, Form, Input, InputNumber, Result } from 'antd';
import { DeleteOutlined, FileTextOutlined, HomeOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { Seo } from '@shared/components/Seo';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { useAuthStore } from '@features/auth/stores/auth.store';
import { resolveProductImageUrl } from '@features/products/api/products.api';
import { productPath } from '@features/products/utils/productPath';
import { useQuoteListStore } from '../stores/quote.store';
import { quotesApi } from '../api/quotes.api';
import type { CreateQuotePayload, Quote } from '../types/quotes.types';

type ContactValues = Omit<CreateQuotePayload, 'items'>;

/** Danh sách sản phẩm cần báo giá + thông tin liên hệ — không bắt buộc đăng nhập */
export function QuoteRequestPage() {
  const { message } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const { items, update, remove, clear } = useQuoteListStore();
  const [form] = Form.useForm<ContactValues>();
  const [sent, setSent] = useState<Quote | null>(null);

  const submit = useMutation({
    mutationFn: (values: ContactValues) =>
      quotesApi.create({
        ...values,
        items: items.map((i) => ({ product_id: i.id, quantity: i.quantity, note: i.note?.trim() || undefined })),
      }),
    onSuccess: (quote) => {
      clear();
      setSent(quote);
      window.scrollTo({ top: 0 });
    },
    onError: (err) => message.error(getApiErrorMessage(err, 'Gửi yêu cầu thất bại, vui lòng thử lại')),
  });

  if (sent) {
    return (
      <div className="py-10">
        <Result
          status="success"
          title={`Đã gửi yêu cầu báo giá ${sent.quote_number}`}
          subTitle={`Cửa hàng sẽ gửi báo giá tới ${sent.email} trong giờ làm việc. Bạn có thể xem lại yêu cầu bất cứ lúc nào qua đường link bên dưới.`}
          extra={[
            <Link key="view" to={ROUTES.QUOTE_VIEW.replace(':token', sent.access_token)}>
              <Button type="primary" style={{ background: COLORS.primary }}>Xem yêu cầu</Button>
            </Link>,
            <Link key="home" to={ROUTES.HOME}><Button>Tiếp tục xem sản phẩm</Button></Link>,
          ]}
        />
      </div>
    );
  }

  return (
    <div className="py-4">
      <Seo title="Yêu cầu báo giá" path={ROUTES.QUOTE_REQUEST} noindex />
      <Breadcrumb
        style={{ marginBottom: 16, fontSize: 13 }}
        items={[
          { title: <Link to={ROUTES.HOME}><HomeOutlined /> Trang chủ</Link> },
          { title: <span className="text-gray-500">Yêu cầu báo giá</span> },
        ]}
      />
      <h1 className="text-2xl font-bold text-gray-800 mb-1">Yêu cầu báo giá</h1>
      <p className="text-gray-500 mb-5">
        Mua số lượng lớn, cho dự án hoặc cần giá riêng cho doanh nghiệp? Gửi danh sách thiết bị, cửa hàng sẽ báo giá qua email.
      </p>

      {items.length === 0 ? (
        <div className="py-12 bg-white rounded-xl border border-gray-100">
          <Empty
            image={<FileTextOutlined style={{ fontSize: 56, color: '#d1d5db' }} />}
            description="Chưa có sản phẩm nào. Bấm “Yêu cầu báo giá” ở trang chi tiết sản phẩm để thêm vào danh sách."
          >
            <Link to={ROUTES.PRODUCTS}>
              <Button type="primary" style={{ background: COLORS.primary }}>Xem sản phẩm</Button>
            </Link>
          </Empty>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          <section className="lg:col-span-3 bg-white rounded-xl border border-gray-100 divide-y divide-gray-100" aria-label="Sản phẩm cần báo giá">
            {items.map((item) => (
              <div key={item.id} className="p-4 flex gap-3">
                <img
                  src={item.image_url ? resolveProductImageUrl(item.image_url) : '/placeholder.png'}
                  alt=""
                  className="w-16 h-16 object-contain border border-gray-100 rounded-lg shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <Link to={productPath(item)} className="font-medium text-gray-800 hover:text-red-600 line-clamp-2">
                    {item.name}
                  </Link>
                  <div className="text-xs text-gray-400 mb-2">{item.sku}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <InputNumber
                      min={1}
                      max={100000}
                      value={item.quantity}
                      onChange={(v) => update(item.id, { quantity: Math.max(1, Number(v) || 1) })}
                      aria-label={`Số lượng ${item.name}`}
                      style={{ width: 150 }}
                      addonAfter="cái"
                    />
                    <Input
                      value={item.note ?? ''}
                      onChange={(e) => update(item.id, { note: e.target.value })}
                      placeholder="Ghi chú (tuỳ chọn)"
                      maxLength={255}
                      className="flex-1 min-w-[160px]"
                      aria-label={`Ghi chú cho ${item.name}`}
                    />
                  </div>
                </div>
                <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(item.id)} aria-label={`Bỏ ${item.name}`} />
              </div>
            ))}
          </section>

          <section className="lg:col-span-2 bg-white rounded-xl border border-gray-100 p-5" aria-label="Thông tin liên hệ">
            <h2 className="text-base font-semibold text-gray-800 mb-4">Thông tin liên hệ</h2>
            <Form<ContactValues>
              form={form}
              layout="vertical"
              requiredMark={false}
              initialValues={{ contact_name: user?.full_name, email: user?.email }}
              onFinish={(v) => submit.mutate(v)}
            >
              <Form.Item name="contact_name" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên' }]}>
                <Input maxLength={150} autoComplete="name" />
              </Form.Item>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
                <Form.Item name="phone" label="Số điện thoại" rules={[{ required: true, pattern: /^(\+?84|0)[\d\s.]{9,13}$/, message: 'Số điện thoại không hợp lệ' }]}>
                  <Input maxLength={20} autoComplete="tel" inputMode="tel" />
                </Form.Item>
                <Form.Item name="email" label="Email nhận báo giá" rules={[{ required: true, type: 'email', message: 'Email không hợp lệ' }]}>
                  <Input maxLength={255} autoComplete="email" />
                </Form.Item>
              </div>
              <Form.Item name="company_name" label="Công ty (tuỳ chọn)">
                <Input maxLength={255} autoComplete="organization" />
              </Form.Item>
              <Form.Item
                name="tax_code"
                label="Mã số thuế (tuỳ chọn)"
                rules={[{ pattern: /^\s*(\d{10}(-\d{3})?)?\s*$/, message: 'Mã số thuế gồm 10 hoặc 13 chữ số (VD: 0101234567-001)' }]}
              >
                <Input maxLength={20} inputMode="numeric" />
              </Form.Item>
              <Form.Item name="note" label="Yêu cầu thêm">
                <Input.TextArea rows={3} maxLength={2000} placeholder="Dự án, thời gian cần hàng, yêu cầu lắp đặt..." />
              </Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                block
                size="large"
                loading={submit.isPending}
                style={{ background: COLORS.primary }}
              >
                Gửi yêu cầu báo giá ({items.length} sản phẩm)
              </Button>
              {!user && (
                <p className="text-xs text-gray-500 mt-3 mb-0">
                  <Link to={ROUTES.LOGIN} className="text-red-600">Đăng nhập</Link> để xem lại các báo giá trong tài khoản.
                </p>
              )}
            </Form>
          </section>
        </div>
      )}
    </div>
  );
}
