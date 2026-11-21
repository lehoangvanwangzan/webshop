import { useState } from 'react';
import { Form, Input, Button, App, Result } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { authApi } from '../api/auth.api';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';
import styles from '@layouts/AuthLayout.module.css';

interface FormValues {
  new_password: string;
  confirm_password: string;
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();
  const navigate = useNavigate();

  if (!token) {
    return (
      <Result
        status="warning"
        title="Link không hợp lệ"
        subTitle="Link đặt lại mật khẩu bị thiếu hoặc sai. Vui lòng yêu cầu link mới."
        extra={<Link to={ROUTES.FORGOT_PASSWORD}><Button type="primary">Yêu cầu link mới</Button></Link>}
      />
    );
  }

  const onFinish = async ({ new_password }: FormValues) => {
    setLoading(true);
    try {
      const res = await authApi.resetPassword(token, new_password);
      message.success(res.message);
      navigate(ROUTES.LOGIN, { replace: true });
    } catch (err) {
      message.error(getApiErrorMessage(err, 'Không đặt lại được mật khẩu'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1 className={styles.title}>Đặt mật khẩu mới</h1>
      <p className={styles.subtitle}>Mật khẩu có ít nhất 6 ký tự. Đặt xong, bạn đăng nhập lại bằng mật khẩu mới.</p>

      <Form name="reset-password" layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="new_password"
          label="Mật khẩu mới"
          rules={[{ required: true, message: 'Vui lòng nhập mật khẩu mới' }, { min: 6, message: 'Tối thiểu 6 ký tự' }]}
        >
          <Input.Password prefix={<LockOutlined style={{ color: '#94a3b8' }} />} autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirm_password"
          label="Nhập lại mật khẩu mới"
          dependencies={['new_password']}
          rules={[
            { required: true, message: 'Vui lòng nhập lại mật khẩu' },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || getFieldValue('new_password') === value
                  ? Promise.resolve()
                  : Promise.reject(new Error('Mật khẩu nhập lại không khớp')),
            }),
          ]}
        >
          <Input.Password prefix={<LockOutlined style={{ color: '#94a3b8' }} />} autoComplete="new-password" />
        </Form.Item>
        <Form.Item style={{ marginBottom: 20, marginTop: 8 }}>
          <Button type="primary" htmlType="submit" block loading={loading} style={{ fontWeight: 600 }}>
            Đặt lại mật khẩu
          </Button>
        </Form.Item>
      </Form>
    </>
  );
}
