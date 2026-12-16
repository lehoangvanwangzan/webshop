import { useEffect, useState } from 'react';
import { Alert, App, Button, Col, Divider, Form, Image, Input, InputNumber, Row, Select, Space, Typography } from 'antd';
import { DeleteOutlined, ExportOutlined, PlusOutlined } from '@ant-design/icons';
import { resolveProductImageUrl } from '@features/products/api/products.api';
import type { ShopeeDraft } from '../api/shopee.api';

const { Text, Paragraph } = Typography;
const SHOPEE_ORANGE = '#ee4d2d';

/** Phân loại (model) trên Shopee — mặc định 1 phân loại là chính sản phẩm */
interface ModelRow {
  name: string;
  price: number;
  stock: number;
  sku: string;
  /** Chỉ số ảnh sản phẩm dùng làm ảnh phân loại */
  image_index: number;
}

/** Shopee giới hạn tên tuỳ chọn phân loại 20 ký tự */
const MODEL_NAME_MAX = 20;

interface Values {
  name: string;
  description: string;
  models: ModelRow[];
  brand: string;
  weight_g: number;
  length: number;
  width: number;
  height: number;
}

/** Thông số đóng gói lần trước (lưu trên trình duyệt) — dùng lại cho sản phẩm cùng loại */
const PACK_KEY = 'webshop.shopee.pack';
const loadPack = () => {
  try {
    return JSON.parse(localStorage.getItem(PACK_KEY) || '{}') as Partial<Values>;
  } catch {
    return {};
  }
};

/** Extension "WebShop → Shopee" đánh dấu thẻ <html> khi đã cài */
const extensionVersion = () => document.documentElement.dataset.webshopShopeeExt;

interface ExtReply {
  ok?: boolean;
  error?: string;
  images?: number;
  warnings?: string[];
}

/** Gửi job cho extension qua window.postMessage, chờ phản hồi */
function sendToExtension(job: Record<string, unknown>): Promise<ExtReply> {
  const requestId = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMsg);
      resolve({ ok: false, error: 'Extension không phản hồi (thử tải lại trang)' });
    }, 60_000);
    function onMsg(ev: MessageEvent) {
      const d = ev.data;
      if (ev.source !== window || d?.source !== 'webshop-shopee-ext' || d.requestId !== requestId) return;
      window.clearTimeout(timer);
      window.removeEventListener('message', onMsg);
      resolve(d);
    }
    window.addEventListener('message', onMsg);
    window.postMessage({ source: 'webshop', type: 'SHOPEE_FILL', requestId, job }, window.location.origin);
  });
}

export function ShopeeExtensionPanel({ draft }: { draft: ShopeeDraft }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [sending, setSending] = useState(false);
  const [ext, setExt] = useState(extensionVersion);

  // Content script chạy ở document_start nhưng có thể vừa cài xong → kiểm tra lại vài lần
  useEffect(() => {
    if (ext) return;
    const t = window.setInterval(() => setExt(extensionVersion()), 1000);
    return () => window.clearInterval(t);
  }, [ext]);

  useEffect(() => {
    const pack = loadPack();
    form.setFieldsValue({
      name: draft.defaults.item_name,
      description: draft.defaults.description,
      models: [
        {
          name: draft.product.sku.slice(0, MODEL_NAME_MAX),
          price: draft.defaults.price,
          stock: draft.defaults.stock,
          sku: draft.product.sku,
          image_index: 0,
        },
      ],
      brand: draft.product.brand_name ?? '',
      weight_g: pack.weight_g ?? 500,
      length: pack.length ?? 20,
      width: pack.width ?? 15,
      height: pack.height ?? 8,
    });
  }, [draft, form]);

  const submit = async () => {
    const v = await form.validateFields();
    localStorage.setItem(
      PACK_KEY,
      JSON.stringify({ weight_g: v.weight_g, length: v.length, width: v.width, height: v.height }),
    );
    setSending(true);
    const res = await sendToExtension({
      product_id: draft.product.id,
      sku: draft.product.sku,
      image_urls: draft.product.images.map((src) => new URL(resolveProductImageUrl(src), window.location.origin).toString()),
      name: v.name,
      description: v.description,
      brand: v.brand,
      weight_g: v.weight_g,
      length: v.length,
      width: v.width,
      height: v.height,
      price: v.models[0]?.price,
      stock: v.models[0]?.stock,
      models: v.models,
      specs: draft.product.specs,
      warranty_months: draft.product.warranty_months,
    });
    setSending(false);
    if (!res.ok) {
      message.error(res.error || 'Gửi sang extension thất bại', 8);
      return;
    }
    message.success(`Đã mở Shopee — đang tự điền (${res.images} ảnh)`);
    for (const w of res.warnings ?? []) message.warning(w, 6);
  };

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        title="Đăng bằng extension (không cần Shopee Open Platform)"
        description={
          <span>
            Extension mở trang <b>Thêm sản phẩm</b> trên Kênh Người Bán (bạn cần đăng nhập sẵn) và tự điền ảnh, tên, mô tả,
            thương hiệu, <b>thông tin chi tiết</b> (theo thông số kỹ thuật), <b>phân loại hàng</b> kèm ảnh, giá, kho, SKU, cân nặng,
            kích thước. Ngành hàng do Shopee tự gợi ý theo tên. Bạn kiểm tra lại rồi <b>tự bấm Lưu</b>.
          </span>
        }
      />
      {!ext && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title="Chưa phát hiện extension"
          description={
            <Paragraph style={{ margin: 0 }}>
              Mở <Text code>chrome://extensions</Text> → bật <b>Developer mode</b> → <b>Load unpacked</b> → chọn thư mục{' '}
              <Text code>extension-shopee-filler</Text> trong dự án, rồi tải lại trang này.
            </Paragraph>
          }
        />
      )}

      <Space wrap size={6} style={{ marginBottom: 12 }}>
        {draft.product.images.map((src) => (
          <Image key={src} src={resolveProductImageUrl(src)} width={56} height={56} style={{ objectFit: 'cover', borderRadius: 4 }} />
        ))}
        <Text type="secondary">{draft.product.images.length}/9 ảnh (tự chuyển về ảnh vuông nền trắng)</Text>
      </Space>

      <Form form={form} layout="vertical">
        <Form.Item name="name" label="Tên sản phẩm" rules={[{ required: true }, { min: 10, message: 'Tối thiểu 10 ký tự' }]}>
          <Input showCount maxLength={120} />
        </Form.Item>
        <Form.Item name="description" label="Mô tả (văn bản)" rules={[{ required: true }]}>
          <Input.TextArea rows={5} showCount maxLength={3000} />
        </Form.Item>
        <Form.Item name="brand" label="Thương hiệu (tên trên Shopee)">
          <Input placeholder="VD: Ruijie" />
        </Form.Item>

        <Divider titlePlacement="start" plain style={{ margin: '4px 0 12px' }}>
          Phân loại hàng (model) — sản phẩm không có biến thể thì giữ 1 phân loại là chính nó
        </Divider>
        <Form.List name="models">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name }) => (
                <Row gutter={8} key={key} align="top">
                  <Col span={6}>
                    <Form.Item
                      name={[name, 'name']}
                      label={name === 0 ? 'Tên phân loại' : undefined}
                      rules={[{ required: true, message: 'Nhập tên' }, { max: MODEL_NAME_MAX, message: `Tối đa ${MODEL_NAME_MAX} ký tự` }]}
                    >
                      <Input maxLength={MODEL_NAME_MAX} />
                    </Form.Item>
                  </Col>
                  <Col span={5}>
                    <Form.Item
                      name={[name, 'price']}
                      label={name === 0 ? 'Giá (đ)' : undefined}
                      rules={[{ required: true, message: 'Nhập giá' }, { type: 'number', min: 1000, message: '≥ 1.000đ' }]}
                    >
                      <InputNumber<number>
                        style={{ width: '100%' }}
                        min={0}
                        step={1000}
                        formatter={(x) => `${x ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                        parser={(x) => Number((x ?? '').replace(/\./g, ''))}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={3}>
                    <Form.Item name={[name, 'stock']} label={name === 0 ? 'Kho' : undefined} rules={[{ required: true, message: 'Nhập kho' }]}>
                      <InputNumber style={{ width: '100%' }} min={0} precision={0} />
                    </Form.Item>
                  </Col>
                  <Col span={5}>
                    <Form.Item name={[name, 'sku']} label={name === 0 ? 'SKU phân loại' : undefined}>
                      <Input maxLength={100} />
                    </Form.Item>
                  </Col>
                  <Col span={4}>
                    <Form.Item name={[name, 'image_index']} label={name === 0 ? 'Ảnh phân loại' : undefined}>
                      <Select
                        disabled={!draft.product.images.length}
                        options={draft.product.images.map((src, i) => ({
                          value: i,
                          label: (
                            <Space size={4}>
                              <img src={resolveProductImageUrl(src)} alt="" width={20} height={20} style={{ objectFit: 'cover' }} />
                              Ảnh {i + 1}
                            </Space>
                          ),
                        }))}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={1} style={{ paddingTop: name === 0 ? 30 : 0 }}>
                    {fields.length > 1 && <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} />}
                  </Col>
                </Row>
              ))}
              <Button
                type="dashed"
                size="small"
                icon={<PlusOutlined />}
                style={{ marginBottom: 12 }}
                disabled={fields.length >= 50}
                onClick={() => {
                  const first = form.getFieldValue(['models', 0]) as ModelRow | undefined;
                  add({ name: '', price: first?.price, stock: first?.stock, sku: '', image_index: Math.min(fields.length, Math.max(draft.product.images.length - 1, 0)) });
                }}
              >
                Thêm phân loại
              </Button>
            </>
          )}
        </Form.List>

        <Row gutter={12}>
          <Col span={6}>
            <Form.Item name="weight_g" label="Cân nặng (gram)" rules={[{ required: true }]}>
              <InputNumber style={{ width: '100%' }} min={1} precision={0} />
            </Form.Item>
          </Col>
          {(['length', 'width', 'height'] as const).map((k) => (
            <Col span={6} key={k}>
              <Form.Item name={k} label={{ length: 'Dài (cm)', width: 'Rộng (cm)', height: 'Cao (cm)' }[k]} rules={[{ required: true }]}>
                <InputNumber style={{ width: '100%' }} min={1} max={300} precision={0} />
              </Form.Item>
            </Col>
          ))}
        </Row>
      </Form>

      <Button
        type="primary"
        block
        icon={<ExportOutlined />}
        loading={sending}
        disabled={!ext}
        style={ext ? { background: SHOPEE_ORANGE, borderColor: SHOPEE_ORANGE } : undefined}
        onClick={submit}
      >
        Mở Shopee &amp; tự điền
      </Button>
    </div>
  );
}
