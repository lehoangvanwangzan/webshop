import { useState } from 'react';
import { Form, Input, Button, App, Result } from 'antd';
import { MailOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { Link } from 'react-router';
import { authApi } from '../api/auth.api';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';

const PRIMARY = '#6366f1';

export function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { message } = App.useApp();

  const onFinish = async ({ email }: { email: string }) => {
    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSentTo(email.trim());
    } catch (err) {
      message.error(getApiErrorMessage(err, 'Không gửi được yêu cầu, vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  if (sentTo) {
    return (
      <Result
        status="success"
        title="Kiểm tra hộp thư của bạn"
        subTitle={
          <>
            Nếu <b>{sentTo}</b> đã đăng ký tài khoản, chúng tôi đã gửi link đặt lại mật khẩu.
            Link có hiệu lực trong 30 phút. Hãy kiểm tra cả mục Spam / Quảng cáo.
          </>
        }
        extra={[
          <Link key="login" to={ROUTES.LOGIN}>
            <Button type="primary" style={{ background: PRIMARY }}>Quay lại đăng nhập</Button>
          </Link>,
          <Button key="again" onClick={() => setSentTo(null)}>Gửi lại</Button>,
        ]}
      />
    );
  }

  return (
    <>
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 700, color: '#111827', letterSpacing: '-0.3px' }}>
          Quên mật khẩu?
        </h2>
        <p style={{ margin: 0, color: '#6b7280', fontSize: 14 }}>
          Nhập email đã đăng ký, chúng tôi sẽ gửi link để bạn đặt mật khẩu mới.
        </p>
      </div>

      <Form name="forgot-password" layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="email"
          label={<span style={{ fontWeight: 500, color: '#374151' }}>Email</span>}
          rules={[
            { required: true, message: 'Vui lòng nhập email' },
            { type: 'email', message: 'Email không hợp lệ' },
          ]}
        >
          <Input
            prefix={<MailOutlined style={{ color: '#9ca3af' }} />}
            placeholder="you@example.com"
            autoComplete="email"
            style={{ borderRadius: 10 }}
          />
        </Form.Item>
        <Form.Item style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            htmlType="submit"
            block
            loading={loading}
            style={{ height: 46, borderRadius: 10, fontWeight: 600, background: `linear-gradient(135deg, ${PRIMARY}, #8b5cf6)`, border: 'none' }}
          >
            Gửi link đặt lại mật khẩu
          </Button>
        </Form.Item>
      </Form>

      <div style={{ textAlign: 'center', fontSize: 14 }}>
        <Link to={ROUTES.LOGIN} style={{ color: PRIMARY, fontWeight: 600 }}>
          <ArrowLeftOutlined /> Quay lại đăng nhập
        </Link>
      </div>
    </>
  );
}
