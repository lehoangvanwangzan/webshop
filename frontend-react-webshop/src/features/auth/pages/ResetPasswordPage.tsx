import { useState } from 'react';
import { Form, Input, Button, App, Result } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { authApi } from '../api/auth.api';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { ROUTES } from '@routes/routes';

const PRIMARY = '#6366f1';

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
        extra={<Link to={ROUTES.FORGOT_PASSWORD}><Button type="primary" style={{ background: PRIMARY }}>Yêu cầu link mới</Button></Link>}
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
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 700, color: '#111827', letterSpacing: '-0.3px' }}>
          Đặt mật khẩu mới
        </h2>
        <p style={{ margin: 0, color: '#6b7280', fontSize: 14 }}>Mật khẩu tối thiểu 6 ký tự.</p>
      </div>

      <Form name="reset-password" layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="new_password"
          label={<span style={{ fontWeight: 500, color: '#374151' }}>Mật khẩu mới</span>}
          rules={[{ required: true, message: 'Vui lòng nhập mật khẩu mới' }, { min: 6, message: 'Tối thiểu 6 ký tự' }]}
        >
          <Input.Password prefix={<LockOutlined style={{ color: '#9ca3af' }} />} autoComplete="new-password" style={{ borderRadius: 10 }} />
        </Form.Item>
        <Form.Item
          name="confirm_password"
          label={<span style={{ fontWeight: 500, color: '#374151' }}>Nhập lại mật khẩu mới</span>}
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
          <Input.Password prefix={<LockOutlined style={{ color: '#9ca3af' }} />} autoComplete="new-password" style={{ borderRadius: 10 }} />
        </Form.Item>
        <Form.Item style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            htmlType="submit"
            block
            loading={loading}
            style={{ height: 46, borderRadius: 10, fontWeight: 600, background: `linear-gradient(135deg, ${PRIMARY}, #8b5cf6)`, border: 'none' }}
          >
            Đặt lại mật khẩu
          </Button>
        </Form.Item>
      </Form>
    </>
  );
}
