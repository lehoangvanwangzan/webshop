import { useState } from 'react';
import { Form, Input, Button, App } from 'antd';
import { MailOutlined, LockOutlined } from '@ant-design/icons';
import { Link, useNavigate, useLocation } from 'react-router';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/auth.store';
import { mergeGuestCartAfterLogin, getApiErrorMessage } from '@features/cart/hooks/useCart';
import type { LoginDto } from '../types/auth.types';
import { ROUTES } from '@routes/routes';
import styles from '@layouts/AuthLayout.module.css';

const iconStyle = { color: '#94a3b8' };

export function LoginPage() {
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);

  const from = (location.state as { from?: string })?.from ?? ROUTES.HOME;

  const onFinish = async (values: LoginDto) => {
    setLoading(true);
    try {
      const data = await authApi.login(values);
      setAuth(data.user, data.access_token);
      await mergeGuestCartAfterLogin();
      message.success(`Xin chào ${data.user.full_name}`);
      navigate(from, { replace: true });
    } catch (err) {
      message.error(getApiErrorMessage(err, 'Đăng nhập không thành công. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1 className={styles.title}>Đăng nhập</h1>
      <p className={styles.subtitle}>Dùng email bạn đã đăng ký tài khoản tại cửa hàng.</p>

      <Form name="login" layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: 'Vui lòng nhập email' },
            { type: 'email', message: 'Email không hợp lệ' },
          ]}
        >
          <Input prefix={<MailOutlined style={iconStyle} />} placeholder="ten@congty.vn" autoComplete="email" />
        </Form.Item>

        <Form.Item
          name="password"
          className={styles.splitLabel}
          label={
            <span>
              Mật khẩu
              <Link to={ROUTES.FORGOT_PASSWORD}>Quên mật khẩu?</Link>
            </span>
          }
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu' },
            { min: 6, message: 'Mật khẩu có ít nhất 6 ký tự' },
          ]}
        >
          <Input.Password prefix={<LockOutlined style={iconStyle} />} autoComplete="current-password" />
        </Form.Item>

        <Form.Item style={{ marginBottom: 20, marginTop: 8 }}>
          <Button type="primary" htmlType="submit" block loading={loading} style={{ fontWeight: 600 }}>
            Đăng nhập
          </Button>
        </Form.Item>
      </Form>

      <p className={styles.footnote}>
        Chưa có tài khoản? <Link to={ROUTES.REGISTER} state={location.state}>Tạo tài khoản</Link>
      </p>
    </>
  );
}
