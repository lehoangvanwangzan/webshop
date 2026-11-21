import { useState } from 'react';
import { Form, Input, Button, App } from 'antd';
import { MailOutlined, LockOutlined, UserOutlined, PhoneOutlined } from '@ant-design/icons';
import { Link, useLocation, useNavigate } from 'react-router';
import { authApi } from '../api/auth.api';
import type { RegisterDto } from '../types/auth.types';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';
import styles from '@layouts/AuthLayout.module.css';

const iconStyle = { color: '#94a3b8' };
const optional = <span style={{ color: '#94a3b8', fontWeight: 400 }}>(tuỳ chọn)</span>;

export function RegisterPage() {
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const onFinish = async ({ full_name, email, password, phone }: RegisterDto) => {
    setLoading(true);
    try {
      await authApi.register({ full_name, email, password, phone });
      message.success('Đã tạo tài khoản. Mời bạn đăng nhập.');
      // Giữ trang cần quay lại (VD: thanh toán) cho bước đăng nhập
      navigate(ROUTES.LOGIN, { replace: true, state: location.state });
    } catch (err) {
      message.error(getApiErrorMessage(err, 'Không tạo được tài khoản. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1 className={styles.title}>Tạo tài khoản</h1>
      <p className={styles.subtitle}>Để đặt hàng, theo dõi đơn và lưu địa chỉ giao hàng.</p>

      <Form name="register" layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0 16px' }}>
          <Form.Item
            name="full_name"
            label="Họ và tên"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập họ tên' },
              { min: 2, message: 'Ít nhất 2 ký tự' },
            ]}
          >
            <Input prefix={<UserOutlined style={iconStyle} />} placeholder="Nguyễn Văn A" autoComplete="name" />
          </Form.Item>

          <Form.Item
            name="phone"
            label={<span>Số điện thoại {optional}</span>}
            rules={[{ pattern: /^(0|\+84)[0-9]{9}$/, message: 'Số điện thoại không hợp lệ' }]}
          >
            <Input prefix={<PhoneOutlined style={iconStyle} />} placeholder="0901234567" autoComplete="tel" />
          </Form.Item>
        </div>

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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0 16px' }}>
          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu' },
              { min: 6, message: 'Ít nhất 6 ký tự' },
            ]}
            hasFeedback
          >
            <Input.Password prefix={<LockOutlined style={iconStyle} />} autoComplete="new-password" />
          </Form.Item>

          <Form.Item
            name="confirm_password"
            label="Nhập lại mật khẩu"
            dependencies={['password']}
            hasFeedback
            rules={[
              { required: true, message: 'Vui lòng nhập lại mật khẩu' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) return Promise.resolve();
                  return Promise.reject(new Error('Mật khẩu không khớp'));
                },
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined style={iconStyle} />} autoComplete="new-password" />
          </Form.Item>
        </div>

        <Form.Item style={{ marginBottom: 20, marginTop: 8 }}>
          <Button type="primary" htmlType="submit" block loading={loading} style={{ fontWeight: 600 }}>
            Tạo tài khoản
          </Button>
        </Form.Item>
      </Form>

      <p className={styles.footnote}>
        Đã có tài khoản? <Link to={ROUTES.LOGIN} state={location.state}>Đăng nhập</Link>
      </p>
    </>
  );
}
