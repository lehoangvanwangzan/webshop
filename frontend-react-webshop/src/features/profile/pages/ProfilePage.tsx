import { useEffect } from 'react';
import { Link } from 'react-router';
import { App, Avatar, Breadcrumb, Button, Form, Input, Popconfirm, Radio, Spin, Tabs, Upload } from 'antd';
import {
  CameraOutlined,
  DeleteOutlined,
  HomeOutlined,
  LockOutlined,
  ProfileOutlined,
  UserOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { resolveAvatarUrl } from '@features/users/api/users.api';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import { formatVnd } from '@features/products/utils/price';
import {
  useProfile,
  useUpdateProfile,
  useChangePassword,
  useUploadAvatar,
  useRemoveAvatar,
} from '../hooks/useProfile';
import type { Profile, UpdateProfilePayload } from '../types/profile.types';

const PHONE_RULE = { pattern: /^(0|\+84)\d{9,10}$/, message: 'Số điện thoại không hợp lệ' };
const MAX_AVATAR_MB = 5;

export function ProfilePage() {
  const { data: profile, isLoading, isError, refetch } = useProfile();

  if (isLoading) {
    return <div className="py-24 flex justify-center"><Spin size="large" /></div>;
  }
  if (isError || !profile) {
    return (
      <div className="py-24 text-center">
        <p className="text-gray-500 mb-4">Không tải được thông tin tài khoản.</p>
        <Button onClick={() => refetch()}>Thử lại</Button>
      </div>
    );
  }

  return (
    <div className="py-4">
      <Breadcrumb
        style={{ marginBottom: 16, fontSize: 13 }}
        items={[
          { title: <Link to={ROUTES.HOME}><HomeOutlined /> Trang chủ</Link> },
          { title: <span className="text-gray-500">Tài khoản của tôi</span> },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 xl:col-span-3">
          <ProfileSummary profile={profile} />
        </aside>

        <section className="lg:col-span-8 xl:col-span-9 bg-white rounded-xl border border-gray-100 px-4 sm:px-6 pb-6">
          <Tabs
            items={[
              {
                key: 'info',
                label: <span><UserOutlined /> Thông tin cá nhân</span>,
                children: <PersonalInfoForm profile={profile} />,
              },
              {
                key: 'address',
                label: <span><EnvironmentOutlined /> Địa chỉ giao hàng</span>,
                children: <AddressForm profile={profile} />,
              },
              {
                key: 'password',
                label: <span><LockOutlined /> Đổi mật khẩu</span>,
                children: <ChangePasswordForm />,
              },
            ]}
          />
        </section>
      </div>
    </div>
  );
}

/* ─── Cột trái: avatar + thống kê ─── */

function ProfileSummary({ profile }: { profile: Profile }) {
  const { message } = App.useApp();
  const uploadAvatar = useUploadAvatar();
  const removeAvatar = useRemoveAvatar();
  const avatarSrc = resolveAvatarUrl(profile.avatar_url ?? undefined);

  const handleSelect = (file: File) => {
    if (!file.type.startsWith('image/')) {
      message.error('Vui lòng chọn file ảnh');
    } else if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      message.error(`Ảnh tối đa ${MAX_AVATAR_MB}MB`);
    } else {
      uploadAvatar.mutate(file, {
        onSuccess: () => message.success('Đã cập nhật ảnh đại diện'),
        onError: (err) => message.error(getApiErrorMessage(err, 'Không tải được ảnh lên')),
      });
    }
    return false; // tự upload, không để antd gửi request
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-5 lg:sticky lg:top-40">
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <Avatar size={96} src={avatarSrc} icon={<UserOutlined />} style={{ background: avatarSrc ? undefined : COLORS.primary }} />
          <Upload accept="image/*" showUploadList={false} beforeUpload={handleSelect}>
            <Button
              shape="circle"
              size="small"
              icon={<CameraOutlined />}
              loading={uploadAvatar.isPending}
              className="!absolute bottom-0 right-0 shadow"
              title="Đổi ảnh đại diện"
            />
          </Upload>
        </div>
        <div className="mt-3 font-semibold text-gray-800 text-lg">{profile.full_name}</div>
        <div className="text-sm text-gray-500 break-all">{profile.email}</div>
        {profile.avatar_url && (
          <Popconfirm title="Xoá ảnh đại diện?" okText="Xoá" cancelText="Huỷ" onConfirm={() => removeAvatar.mutate()}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />} loading={removeAvatar.isPending}>
              Xoá ảnh
            </Button>
          </Popconfirm>
        )}
        <div className="text-xs text-gray-400 mt-1">
          Thành viên từ {new Date(profile.created_at).toLocaleDateString('vi-VN')}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-5">
        <div className="rounded-lg bg-gray-50 p-3 text-center">
          <div className="text-lg font-bold text-gray-800">{profile.total_orders}</div>
          <div className="text-xs text-gray-500">Đơn hàng</div>
        </div>
        <div className="rounded-lg bg-gray-50 p-3 text-center">
          <div className="text-sm font-bold truncate" style={{ color: COLORS.primary }}>{formatVnd(profile.total_spent)}</div>
          <div className="text-xs text-gray-500">Đã chi tiêu</div>
        </div>
      </div>

      <Link to={ROUTES.ORDERS}>
        <Button block className="mt-4" icon={<ProfileOutlined />}>Đơn hàng của tôi</Button>
      </Link>
    </div>
  );
}

/* ─── Tab: thông tin cá nhân ─── */

function PersonalInfoForm({ profile }: { profile: Profile }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<UpdateProfilePayload>();
  const updateProfile = useUpdateProfile();

  useEffect(() => {
    form.setFieldsValue({
      full_name: profile.full_name,
      phone: profile.phone ?? '',
      date_of_birth: profile.date_of_birth ?? '',
      gender: profile.gender,
    });
  }, [profile, form]);

  const onFinish = (values: UpdateProfilePayload) => {
    updateProfile.mutate(
      {
        full_name: values.full_name?.trim(),
        phone: values.phone || undefined,
        date_of_birth: values.date_of_birth || null,
        gender: values.gender ?? null,
      },
      {
        onSuccess: () => message.success('Đã lưu thông tin cá nhân'),
        onError: (err) => message.error(getApiErrorMessage(err)),
      },
    );
  };

  return (
    <Form form={form} layout="vertical" onFinish={onFinish} className="max-w-xl">
      <Form.Item label="Email">
        <Input value={profile.email} disabled />
      </Form.Item>
      <Form.Item
        label="Họ và tên"
        name="full_name"
        rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên' }, { min: 2, message: 'Tối thiểu 2 ký tự' }]}
      >
        <Input maxLength={100} />
      </Form.Item>
      <Form.Item label="Số điện thoại" name="phone" rules={[PHONE_RULE]}>
        <Input maxLength={12} placeholder="VD: 0912345678" />
      </Form.Item>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
        <Form.Item label="Ngày sinh" name="date_of_birth">
          <Input type="date" max={new Date().toISOString().slice(0, 10)} />
        </Form.Item>
        <Form.Item label="Giới tính" name="gender">
          <Radio.Group
            options={[
              { value: 'male', label: 'Nam' },
              { value: 'female', label: 'Nữ' },
              { value: 'other', label: 'Khác' },
            ]}
          />
        </Form.Item>
      </div>
      <Button type="primary" htmlType="submit" loading={updateProfile.isPending} style={{ background: COLORS.primary }}>
        Lưu thay đổi
      </Button>
    </Form>
  );
}

/* ─── Tab: địa chỉ giao hàng mặc định (điền sẵn ở trang thanh toán) ─── */

function AddressForm({ profile }: { profile: Profile }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<UpdateProfilePayload>();
  const updateProfile = useUpdateProfile();

  useEffect(() => {
    form.setFieldsValue({
      address: profile.address ?? '',
      ward: profile.ward ?? '',
      district: profile.district ?? '',
      city: profile.city ?? '',
    });
  }, [profile, form]);

  const onFinish = (values: UpdateProfilePayload) => {
    updateProfile.mutate(
      {
        address: values.address?.trim() ?? '',
        ward: values.ward?.trim() ?? '',
        district: values.district?.trim() ?? '',
        city: values.city?.trim() ?? '',
      },
      {
        onSuccess: () => message.success('Đã lưu địa chỉ giao hàng'),
        onError: (err) => message.error(getApiErrorMessage(err)),
      },
    );
  };

  return (
    <Form form={form} layout="vertical" onFinish={onFinish} className="max-w-xl">
      <p className="text-sm text-gray-500 mb-4">
        Địa chỉ này sẽ được điền sẵn khi bạn đặt hàng.
      </p>
      <Form.Item label="Địa chỉ (số nhà, tên đường)" name="address" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập địa chỉ' }]}>
        <Input maxLength={255} />
      </Form.Item>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
        <Form.Item label="Phường / Xã" name="ward">
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item label="Quận / Huyện" name="district">
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item label="Tỉnh / Thành phố" name="city" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tỉnh / thành phố' }]}>
          <Input maxLength={100} />
        </Form.Item>
      </div>
      <Button type="primary" htmlType="submit" loading={updateProfile.isPending} style={{ background: COLORS.primary }}>
        Lưu địa chỉ
      </Button>
    </Form>
  );
}

/* ─── Tab: đổi mật khẩu ─── */

interface PasswordFormValues {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

function ChangePasswordForm() {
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
    <Form form={form} layout="vertical" onFinish={onFinish} className="max-w-md">
      <Form.Item label="Mật khẩu hiện tại" name="current_password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại' }]}>
        <Input.Password autoComplete="current-password" />
      </Form.Item>
      <Form.Item
        label="Mật khẩu mới"
        name="new_password"
        rules={[{ required: true, message: 'Vui lòng nhập mật khẩu mới' }, { min: 6, message: 'Tối thiểu 6 ký tự' }, { max: 64 }]}
      >
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      <Form.Item
        label="Nhập lại mật khẩu mới"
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
      <Button type="primary" htmlType="submit" loading={changePassword.isPending} style={{ background: COLORS.primary }}>
        Đổi mật khẩu
      </Button>
    </Form>
  );
}
