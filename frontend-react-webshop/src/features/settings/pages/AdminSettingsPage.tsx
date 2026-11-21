import { useEffect, useState } from 'react';
import { App, Form, Input, InputNumber, Spin, Switch } from 'antd';
import { PageLayout } from '@shared/components/PageLayout';
import {
  Globe, CreditCard, BellRing, ShieldCheck, Truck,
  Store, Save,
} from 'lucide-react';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { useChangePassword } from '@features/profile/hooks/useProfile';
import {
  useSettings,
  useUpdateSettings,
  usePaymentMethods,
  useTogglePaymentMethod,
} from '../hooks/useSettings';
import type { Settings } from '../types/settings.types';

/* ─── Types ─── */
type SettingsTab = 'general' | 'shipping' | 'payment' | 'notification' | 'security';

interface NavTab {
  id: SettingsTab;
  label: string;
  icon: React.ElementType;
}

/* ─── Config ─── */
const TABS: NavTab[] = [
  { id: 'general',      label: 'Cấu hình chung', icon: Globe      },
  { id: 'shipping',     label: 'Vận chuyển',      icon: Truck      },
  { id: 'payment',      label: 'Thanh toán',      icon: CreditCard },
  { id: 'notification', label: 'Thông báo',        icon: BellRing   },
  { id: 'security',     label: 'Bảo mật',          icon: ShieldCheck},
];

/** Các tab dùng chung form cấu hình + nút "Lưu cài đặt" */
const FORM_TABS: SettingsTab[] = ['general', 'shipping', 'notification'];

const moneyFormatter = (v?: number | string) => (v || v === 0 ? Number(v).toLocaleString('vi-VN') : '');
const moneyParser = (v?: string) => Number((v ?? '').replace(/\D/g, ''));

/* ─── Sub-components ─── */

function GeneralTab() {
  return (
    <div className="space-y-6">
      <SectionHeader icon={Store} title="Thông tin cửa hàng" />
      <p className="text-xs text-slate-500 -mt-2">Hiển thị ở chân trang website và trong email gửi khách hàng.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
        <Form.Item label="Tên cửa hàng" name="store_name" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên cửa hàng' }]}>
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item label="Email liên hệ" name="store_email" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
          <Input maxLength={150} />
        </Form.Item>
        <Form.Item label="Hotline" name="store_phone">
          <Input maxLength={30} />
        </Form.Item>
        <Form.Item label="Website" name="store_website" rules={[{ type: 'url', message: 'URL không hợp lệ (VD: https://hoangvan.vn)' }]}>
          <Input maxLength={200} placeholder="https://" />
        </Form.Item>
      </div>
      <Form.Item label="Địa chỉ" name="store_address">
        <Input.TextArea rows={2} maxLength={500} />
      </Form.Item>
      <Form.Item label="Mô tả cửa hàng" name="store_description">
        <Input.TextArea rows={3} maxLength={1000} />
      </Form.Item>
    </div>
  );
}

function ShippingTab() {
  return (
    <div className="space-y-6">
      <SectionHeader icon={Truck} title="Phí vận chuyển & tồn kho" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
        <Form.Item
          label="Phí giao hàng tiêu chuẩn (₫)"
          name="shipping_fee"
          rules={[{ required: true, message: 'Vui lòng nhập phí giao hàng' }]}
        >
          <InputNumber<number> min={0} step={5000} formatter={moneyFormatter} parser={moneyParser} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Miễn phí vận chuyển cho đơn từ (₫)"
          name="free_shipping_threshold"
          extra="Nhập 0 để luôn tính phí giao hàng"
          rules={[{ required: true, message: 'Vui lòng nhập ngưỡng miễn phí' }]}
        >
          <InputNumber<number> min={0} step={100000} formatter={moneyFormatter} parser={moneyParser} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Cảnh báo sắp hết hàng khi tồn kho ≤"
          name="low_stock_threshold"
          extra="Hiển thị trong mục Hoạt động gần đây ở Bảng điều khiển"
          rules={[{ required: true, message: 'Vui lòng nhập ngưỡng cảnh báo' }]}
        >
          <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
        </Form.Item>
      </div>
      <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
        <p className="text-xs text-blue-700 leading-relaxed">
          Thay đổi chỉ áp dụng cho đơn đặt sau khi lưu — các đơn đã đặt giữ nguyên phí vận chuyển cũ.
        </p>
      </div>
    </div>
  );
}

function PaymentTab() {
  const { message } = App.useApp();
  const { data: methods, isLoading } = usePaymentMethods();
  const toggle = useTogglePaymentMethod();

  return (
    <div className="space-y-6">
      <SectionHeader icon={CreditCard} title="Phương thức thanh toán" />
      {isLoading ? (
        <div className="py-8 flex justify-center"><Spin /></div>
      ) : (
        <div className="space-y-3">
          {(methods ?? []).map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100"
            >
              <div className="flex items-center gap-3">
                <span className={`w-3 h-3 rounded-full flex-shrink-0 ${
                  m.is_active
                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                    : 'bg-slate-300'
                }`} />
                <div>
                  <p className="font-medium text-slate-700 text-sm">{m.method_name}</p>
                  <p className="text-xs text-slate-400">
                    <span className="font-mono">{m.method_code}</span>
                    {!m.is_configured && <span className="text-amber-600"> · chưa cấu hình trong .env</span>}
                  </p>
                </div>
              </div>
              <Switch
                checked={m.is_active}
                disabled={!m.is_configured && !m.is_active}
                loading={toggle.isPending && toggle.variables?.id === m.id}
                onChange={(checked) =>
                  toggle.mutate(
                    { id: m.id, is_active: checked },
                    {
                      onSuccess: () => message.success(checked ? `Đã bật ${m.method_name}` : `Đã tắt ${m.method_name}`),
                      onError: (err) => message.error(getApiErrorMessage(err)),
                    },
                  )
                }
              />
            </div>
          ))}
        </div>
      )}

      <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
        <p className="text-xs font-semibold text-blue-700 mb-1">Lưu ý</p>
        <p className="text-xs text-blue-600 leading-relaxed">
          Phương thức đang tắt sẽ không hiển thị ở trang thanh toán. Thông tin kết nối cổng thanh toán online
          (mã merchant, khoá bí mật) được cấu hình trong file <code>.env</code> của backend, không lưu trong cơ sở dữ liệu.
        </p>
      </div>
    </div>
  );
}

function NotificationTab() {
  const items: { name: keyof Settings; title: string; desc: string }[] = [
    {
      name: 'notify_order_email',
      title: 'Email cho khách hàng',
      desc: 'Gửi email khi khách đặt hàng thành công và khi đơn hàng đổi trạng thái',
    },
    {
      name: 'notify_admin_new_order',
      title: 'Email báo đơn mới cho quản trị',
      desc: 'Gửi email tới địa chỉ bên dưới mỗi khi có đơn hàng mới',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader icon={BellRing} title="Email & Thông báo" />
      <div className="divide-y divide-slate-50">
        {items.map((item) => (
          <div key={item.name} className="flex items-center justify-between py-4">
            <div className="pr-6">
              <p className="font-semibold text-slate-700 text-sm">{item.title}</p>
              <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
            </div>
            <Form.Item name={item.name} valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          </div>
        ))}
      </div>

      <Form.Item
        label="Email nhận thông báo quản trị"
        name="admin_notify_email"
        rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
      >
        <Input placeholder="admin@hoangvan.vn" maxLength={150} />
      </Form.Item>
      <p className="text-xs text-slate-400 -mt-4">
        Email chỉ được gửi khi backend đã cấu hình máy chủ SMTP (biến SMTP_* trong file .env).
      </p>
    </div>
  );
}

interface PasswordFormValues {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

function SecurityTab() {
  const { message } = App.useApp();
  const [form] = Form.useForm<PasswordFormValues>();
  const changePassword = useChangePassword();

  const onFinish = ({ current_password, new_password }: PasswordFormValues) => {
    changePassword.mutate(
      { current_password, new_password },
      {
        onSuccess: () => {
          message.success('Đã đổi mật khẩu');
          form.resetFields();
        },
        onError: (err) => message.error(getApiErrorMessage(err)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader icon={ShieldCheck} title="Đổi mật khẩu quản trị" />
      <Form form={form} layout="vertical" onFinish={onFinish} className="max-w-md">
        <Form.Item label="Mật khẩu hiện tại" name="current_password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại' }]}>
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          label="Mật khẩu mới"
          name="new_password"
          rules={[{ required: true, message: 'Vui lòng nhập mật khẩu mới' }, { min: 6, message: 'Tối thiểu 6 ký tự' }]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label="Xác nhận mật khẩu mới"
          name="confirm_password"
          dependencies={['new_password']}
          rules={[
            { required: true, message: 'Vui lòng nhập lại mật khẩu mới' },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || getFieldValue('new_password') === value
                  ? Promise.resolve()
                  : Promise.reject(new Error('Mật khẩu nhập lại không khớp')),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <button
          type="submit"
          disabled={changePassword.isPending}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors shadow-md shadow-blue-200 disabled:opacity-60"
        >
          <ShieldCheck className="w-4 h-4" />
          {changePassword.isPending ? 'Đang lưu…' : 'Đổi mật khẩu'}
        </button>
      </Form>
    </div>
  );
}

/* ─── Shared helpers ─── */

function SectionHeader({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return (
    <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
      <div className="p-2 bg-blue-50 rounded-lg">
        <Icon className="w-5 h-5 text-blue-600" />
      </div>
      <h3 className="text-base font-bold text-slate-800">{title}</h3>
    </div>
  );
}

/* ─── Main Page ─── */
export function AdminSettingsPage() {
  const { message } = App.useApp();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [form] = Form.useForm<Settings>();
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();

  useEffect(() => {
    if (settings) form.setFieldsValue(settings);
  }, [settings, form]);

  /** Chỉ gửi các trường đã thay đổi */
  const handleSave = async () => {
    try {
      await form.validateFields();
    } catch {
      message.error('Vui lòng kiểm tra lại các trường báo lỗi');
      return;
    }
    const values = form.getFieldsValue(true) as Settings;
    const changes = Object.fromEntries(
      (Object.keys(values) as (keyof Settings)[])
        .filter((k) => settings && values[k] !== undefined && values[k] !== settings[k])
        .map((k) => [k, typeof values[k] === 'string' ? (values[k] as string).trim() : values[k]]),
    ) as Partial<Settings>;

    if (Object.keys(changes).length === 0) {
      message.info('Không có thay đổi nào');
      return;
    }
    updateSettings.mutate(changes, {
      onSuccess: () => message.success('Đã lưu cài đặt'),
      onError: (err) => message.error(getApiErrorMessage(err)),
    });
  };

  const showForm = FORM_TABS.includes(activeTab);

  return (
    <PageLayout title="Cài đặt" subtitle="Quản lý cấu hình hệ thống và cửa hàng">
      <div className="flex flex-col lg:flex-row gap-6">

        {/* ── Left nav ── */}
        <aside className="w-full lg:w-56 flex-shrink-0">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-2 space-y-1">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`
                  w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all
                  ${activeTab === id
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'}
                `}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                {label}
              </button>
            ))}
          </div>
        </aside>

        {/* ── Right content ── */}
        <div className="flex-1 min-w-0 bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          {isLoading ? (
            <div className="py-16 flex justify-center"><Spin size="large" /></div>
          ) : (
            <>
              {/* Giữ form luôn mount để không mất giá trị đang sửa khi đổi tab */}
              <Form form={form} layout="vertical" style={{ display: showForm ? undefined : 'none' }}>
                <div style={{ display: activeTab === 'general' ? undefined : 'none' }}><GeneralTab /></div>
                <div style={{ display: activeTab === 'shipping' ? undefined : 'none' }}><ShippingTab /></div>
                <div style={{ display: activeTab === 'notification' ? undefined : 'none' }}><NotificationTab /></div>
              </Form>
              {activeTab === 'payment' && <PaymentTab />}
              {activeTab === 'security' && <SecurityTab />}

              {showForm && (
                <div className="mt-8 pt-6 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={handleSave}
                    disabled={updateSettings.isPending}
                    className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors shadow-md shadow-blue-200 disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    {updateSettings.isPending ? 'Đang lưu…' : 'Lưu cài đặt'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

      </div>
    </PageLayout>
  );
}
