import { useState } from 'react';
import { Form, Input, Button, App, Result } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { Link } from 'react-router';
import { authApi } from '../api/auth.api';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';
import styles from '@layouts/AuthLayout.module.css';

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
            <Button type="primary">Quay lại đăng nhập</Button>
          </Link>,
          <Button key="again" onClick={() => setSentTo(null)}>Gửi lại</Button>,
        ]}
      />
    );
  }

  return (
    <>
      <h1 className={styles.title}>Quên mật khẩu</h1>
      <p className={styles.subtitle}>Nhập email đã đăng ký, cửa hàng sẽ gửi link để bạn đặt mật khẩu mới.</p>

      <Form name="forgot-password" layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: 'Vui lòng nhập email' },
            { type: 'email', message: 'Email không hợp lệ' },
          ]}
        >
          <Input
            prefix={<MailOutlined style={{ color: '#94a3b8' }} />}
            placeholder="ten@congty.vn"
            autoComplete="email"
          />
        </Form.Item>
        <Form.Item style={{ marginBottom: 20, marginTop: 8 }}>
          <Button type="primary" htmlType="submit" block loading={loading} style={{ fontWeight: 600 }}>
            Gửi link đặt lại mật khẩu
          </Button>
        </Form.Item>
      </Form>

      <p className={styles.footnote}>
        Đã nhớ ra mật khẩu? <Link to={ROUTES.LOGIN}>Đăng nhập</Link>
      </p>
    </>
  );
}
