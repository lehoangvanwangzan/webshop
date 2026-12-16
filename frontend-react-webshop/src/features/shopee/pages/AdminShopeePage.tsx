import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Descriptions, Popconfirm, Space, Spin, Tag, Typography } from 'antd';
import { ApiOutlined, DisconnectOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { PageLayout } from '@shared/components/PageLayout';
import { COLORS } from '@shared/constants/colors';
import { ROUTES } from '@routes/routes';
import { apiErrorMessage } from '@features/product-crawler/api/product-crawler.api';
import { shopeeApi } from '../api/shopee.api';

const { Paragraph, Text } = Typography;
const SHOPEE_ORANGE = '#ee4d2d';

export function AdminShopeePage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [connecting, setConnecting] = useState(false);
  const { data: status, isLoading } = useQuery({ queryKey: ['shopee-status'], queryFn: shopeeApi.status });

  // Kết quả trả về từ Shopee (callback redirect về đây)
  useEffect(() => {
    const err = params.get('error');
    if (params.get('connected')) message.success('Đã kết nối shop Shopee');
    else if (err) message.error(err, 8);
    if (params.get('connected') || err) {
      setParams({}, { replace: true });
      qc.invalidateQueries({ queryKey: ['shopee-status'] });
    }
  }, [params, setParams, message, qc]);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = await shopeeApi.authUrl();
      window.location.href = url;
    } catch (e) {
      message.error(apiErrorMessage(e));
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    try {
      await shopeeApi.disconnect();
      message.success('Đã ngắt kết nối');
      qc.invalidateQueries({ queryKey: ['shopee-status'] });
    } catch (e) {
      message.error(apiErrorMessage(e));
    }
  };

  return (
    <PageLayout
      title="Kết nối Shopee"
      subtitle="Đăng sản phẩm từ WebShop lên Kênh Người Bán Shopee qua Shopee Open Platform"
      action={
        <Link to={ROUTES.ADMIN_PRODUCTS}>
          <Button icon={<ArrowLeftOutlined />}>Về danh sách sản phẩm</Button>
        </Link>
      }
    >
      {isLoading || !status ? (
        <Spin />
      ) : (
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          {!status.configured && (
            <Alert
              type="warning"
              showIcon
              title="Chưa cấu hình Shopee Open Platform"
              description={
                <div>
                  <Paragraph style={{ marginBottom: 8 }}>
                    1. Đăng ký tài khoản developer và tạo app tại{' '}
                    <a href="https://open.shopee.com" target="_blank" rel="noreferrer">open.shopee.com</a>{' '}
                    (loại app: <b>Seller In House System</b> hoặc <b>ERP System</b>).
                  </Paragraph>
                  <Paragraph style={{ marginBottom: 8 }}>
                    2. Trong app, khai báo Redirect URL: <Text code copyable>{status.redirect_url}</Text>
                  </Paragraph>
                  <Paragraph style={{ marginBottom: 8 }}>
                    3. Thêm vào file <Text code>backend-nest-webshop/.env</Text> rồi khởi động lại backend:
                  </Paragraph>
                  <pre style={{ background: '#f6f6f6', padding: 12, borderRadius: 6, margin: 0 }}>
{`SHOPEE_PARTNER_ID=<Partner ID>
SHOPEE_PARTNER_KEY=<Partner Key>
SHOPEE_ENV=test        # test = sandbox, live = shop thật
SHOPEE_REDIRECT_URL=${status.redirect_url}`}
                  </pre>
                </div>
              }
            />
          )}

          <Card>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="Môi trường">
                {status.env === 'live' ? <Tag color="red">LIVE — shop thật</Tag> : <Tag color="blue">TEST — sandbox</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="Shop">
                {status.shop ? (
                  <Space>
                    <Tag color="green">Đã kết nối</Tag>
                    <b>{status.shop.shop_name || 'Shop'}</b>
                    <Text type="secondary">ID {status.shop.shop_id}</Text>
                  </Space>
                ) : (
                  <Tag>Chưa kết nối</Tag>
                )}
              </Descriptions.Item>
              {status.shop && (
                <Descriptions.Item label="Quyền hết hạn">
                  {new Date(status.shop.refresh_expires_at).toLocaleString('vi-VN')}{' '}
                  <Text type="secondary">(Shopee yêu cầu kết nối lại sau mỗi 30 ngày không dùng)</Text>
                </Descriptions.Item>
              )}
            </Descriptions>

            <Space style={{ marginTop: 16 }}>
              <Button
                type="primary"
                icon={<ApiOutlined />}
                loading={connecting}
                disabled={!status.configured}
                style={status.configured ? { background: SHOPEE_ORANGE, borderColor: SHOPEE_ORANGE } : undefined}
                onClick={connect}
              >
                {status.shop ? 'Kết nối lại' : 'Kết nối shop Shopee'}
              </Button>
              {status.shop && (
                <Popconfirm title="Ngắt kết nối shop Shopee?" okText="Ngắt" cancelText="Hủy" onConfirm={disconnect}>
                  <Button danger icon={<DisconnectOutlined />}>Ngắt kết nối</Button>
                </Popconfirm>
              )}
            </Space>
          </Card>

          <Card size="small" title="Cách đăng sản phẩm">
            <Paragraph style={{ marginBottom: 0 }}>
              Vào <Link to={ROUTES.ADMIN_PRODUCTS} style={{ color: COLORS.primary }}>Quản lý sản phẩm</Link>, bấm nút{' '}
              <Tag color={SHOPEE_ORANGE}>S</Tag> ở cột Hành động → chọn ngành hàng Shopee, thuộc tính, đơn vị vận chuyển → Đăng.
              Sản phẩm đã đăng sẽ được cập nhật (không tạo trùng) ở các lần sau.
            </Paragraph>
          </Card>
        </Space>
      )}
    </PageLayout>
  );
}
