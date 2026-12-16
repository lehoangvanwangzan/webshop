import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, AutoComplete, Button, Col, Divider, Form, Image, Input, InputNumber, Modal, Radio, Result, Row, Select,
  Space, Spin, Tag, Typography,
} from 'antd';
import { ReloadOutlined, ExportOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@features/product-crawler/api/product-crawler.api';
import { resolveProductImageUrl } from '@features/products/api/products.api';
import { ShopeeExtensionPanel } from './ShopeeExtensionPanel';
import {
  shopeeApi,
  type ShopeeAttribute,
  type ShopeeAttributeChoice,
  type ShopeePublishPayload,
  type ShopeePublishResult,
} from '../api/shopee.api';

const { Text } = Typography;
const SHOPEE_ORANGE = '#ee4d2d';
const DESC_MAX = 3000;
const NAME_MAX = 120;

type AttrValue = number | number[] | string | string[] | undefined;

interface FormValues {
  item_name: string;
  description: string;
  price: number;
  stock: number;
  weight: number;
  length: number;
  width: number;
  height: number;
  category_id?: number;
  brand_id?: number;
  logistic_ids: number[];
  item_status: 'NORMAL' | 'UNLIST';
  attrs: Record<string, AttrValue>;
  units: Record<string, string | undefined>;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Giá trị trong form → attribute choice gửi backend (tên trùng giá trị có sẵn thì dùng value_id) */
function toChoice(attr: ShopeeAttribute, v: AttrValue, unit?: string): ShopeeAttributeChoice | null {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) return null;
  const byName = (name: string) => attr.values.find((x) => norm(x.name) === norm(name))?.value_id;
  const choice: ShopeeAttributeChoice = { attribute_id: attr.attribute_id };
  if (typeof v === 'number') choice.value_ids = [v];
  else if (typeof v === 'string') {
    const id = byName(v);
    if (id) choice.value_ids = [id];
    else choice.text = v.trim();
  } else {
    const ids: number[] = [];
    const texts: string[] = [];
    for (const item of v as (number | string)[]) {
      if (typeof item === 'number') ids.push(item);
      else {
        const id = byName(item);
        if (id) ids.push(id);
        else if (item.trim()) texts.push(item.trim());
      }
    }
    if (ids.length) choice.value_ids = ids;
    if (texts.length) choice.text = texts.join(', ');
  }
  if (choice.text && unit) choice.unit = unit;
  return choice.value_ids || choice.text ? choice : null;
}

/** Ngược lại: lần đăng trước → giá trị form */
function fromChoice(attr: ShopeeAttribute, c: ShopeeAttributeChoice): AttrValue {
  const ids = c.value_ids ?? [];
  const nameOf = (id: number) => attr.values.find((x) => x.value_id === id)?.name;
  switch (attr.input) {
    case 'select':
      return ids[0];
    case 'multi_select':
      return ids;
    case 'combo':
      return ids.length ? nameOf(ids[0]) : c.text;
    case 'multi_combo':
      return [...ids.map(nameOf).filter((x): x is string => !!x), ...(c.text ? c.text.split(', ') : [])];
    default:
      return c.text ?? (ids.length ? nameOf(ids[0]) : undefined);
  }
}

function AttributeField({ attr }: { attr: ShopeeAttribute }) {
  const options = attr.values.map((v) => ({ value: v.value_id, label: v.name }));
  const nameOptions = attr.values.map((v) => ({ value: v.name }));
  const filter = (input: string, o?: { label?: string; value?: string | number }) =>
    String(o?.label ?? o?.value ?? '').toLowerCase().includes(input.toLowerCase());

  let control;
  switch (attr.input) {
    case 'select':
      control = <Select showSearch allowClear options={options} filterOption={filter} placeholder="Chọn" />;
      break;
    case 'multi_select':
      control = <Select mode="multiple" allowClear options={options} filterOption={filter} placeholder="Chọn" />;
      break;
    case 'combo':
      control = <AutoComplete allowClear options={nameOptions} filterOption={filter} placeholder="Chọn hoặc nhập" />;
      break;
    case 'multi_combo':
      control = <Select mode="tags" allowClear options={nameOptions} placeholder="Chọn hoặc nhập" />;
      break;
    default:
      control = <Input maxLength={255} placeholder="Nhập" />;
  }

  return (
    <Form.Item label={attr.name} required={attr.mandatory} style={{ marginBottom: 12 }}>
      <Space.Compact style={{ width: '100%' }}>
        <Form.Item
          name={['attrs', String(attr.attribute_id)]}
          noStyle
          rules={attr.mandatory ? [{ required: true, message: `Nhập ${attr.name}` }] : undefined}
        >
          {control}
        </Form.Item>
        {attr.units.length > 0 && (
          <Form.Item name={['units', String(attr.attribute_id)]} noStyle initialValue={attr.units[0]}>
            <Select style={{ width: 100 }} options={attr.units.map((u) => ({ value: u }))} />
          </Form.Item>
        )}
      </Space.Compact>
    </Form.Item>
  );
}

interface Props {
  productId: number | null;
  onClose: () => void;
}

export function ShopeePublishModal({ productId, onClose }: Props) {
  const open = productId !== null;
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<FormValues>();
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ShopeePublishResult | null>(null);
  const categoryId = Form.useWatch('category_id', form);
  const close = () => {
    setResult(null);
    onClose();
  };

  const status = useQuery({ queryKey: ['shopee-status'], queryFn: shopeeApi.status, enabled: open });
  const connected = !!status.data?.configured && !!status.data?.shop;

  const draft = useQuery({
    queryKey: ['shopee-draft', productId],
    queryFn: () => shopeeApi.draft(productId!),
    enabled: open,
  });
  const categories = useQuery({
    queryKey: ['shopee-categories'],
    queryFn: () => shopeeApi.categories(),
    enabled: open && connected,
    staleTime: 30 * 60_000,
  });
  const logistics = useQuery({
    queryKey: ['shopee-logistics'],
    queryFn: shopeeApi.logistics,
    enabled: open && connected,
    staleTime: 10 * 60_000,
  });
  const attributes = useQuery({
    queryKey: ['shopee-attributes', categoryId],
    queryFn: () => shopeeApi.attributes(categoryId!),
    enabled: open && connected && !!categoryId,
    staleTime: 30 * 60_000,
  });
  const brands = useQuery({
    queryKey: ['shopee-brands', categoryId],
    queryFn: () => shopeeApi.brands(categoryId!),
    enabled: open && connected && !!categoryId,
    staleTime: 30 * 60_000,
  });

  const last = draft.data?.linked?.last_payload ?? null;

  // Điền form từ sản phẩm + lần đăng trước
  useEffect(() => {
    if (!open || !draft.data) return;
    const d = draft.data.defaults;
    form.resetFields();
    form.setFieldsValue({
      item_name: last?.item_name ?? d.item_name,
      description: last?.description ?? d.description,
      price: d.price || last?.price,
      stock: d.stock,
      weight: last?.weight ?? 0.5,
      length: last?.length ?? 20,
      width: last?.width ?? 15,
      height: last?.height ?? 8,
      category_id: last?.category_id,
      logistic_ids: last?.logistic_ids ?? [],
      item_status: last?.item_status ?? 'UNLIST',
      attrs: {},
      units: {},
    });
  }, [open, draft.data, last, form]);

  // Thuộc tính: điền lại lựa chọn lần trước khi cùng ngành hàng
  useEffect(() => {
    if (!attributes.data || !last?.attributes || categoryId !== last.category_id) return;
    const attrs: Record<string, AttrValue> = {};
    const units: Record<string, string | undefined> = {};
    for (const c of last.attributes) {
      const a = attributes.data.find((x) => x.attribute_id === c.attribute_id);
      if (!a) continue;
      attrs[String(a.attribute_id)] = fromChoice(a, c);
      if (c.unit) units[String(a.attribute_id)] = c.unit;
    }
    form.setFieldsValue({ attrs, units });
  }, [attributes.data, last, categoryId, form]);

  // Thương hiệu: lần trước → trùng tên thương hiệu của sản phẩm → NoBrand
  useEffect(() => {
    if (!brands.data || !draft.data) return;
    const list = brands.data.list;
    const prev = categoryId === last?.category_id ? last?.brand?.brand_id : undefined;
    const byName = draft.data.product.brand_name
      ? list.find((b) => norm(b.name) === norm(draft.data!.product.brand_name!))?.brand_id
      : undefined;
    const pick = [prev, byName].find((id) => id !== undefined && (id === 0 || list.some((b) => b.brand_id === id)));
    form.setFieldValue('brand_id', pick ?? 0);
  }, [brands.data, draft.data, last, categoryId, form]);

  // Đổi ngành hàng → xoá thuộc tính cũ
  const onCategoryChange = () => form.setFieldsValue({ attrs: {}, units: {} });

  const categoryOptions = useMemo(
    () => (categories.data ?? []).map((c) => ({ value: c.category_id, label: c.path })),
    [categories.data],
  );
  const brandOptions = useMemo(
    () => [
      { value: 0, label: 'No Brand (Không thương hiệu)' },
      ...(brands.data?.list ?? []).map((b) => ({ value: b.brand_id, label: b.name })),
    ],
    [brands.data],
  );

  const submit = async () => {
    const v = await form.validateFields();
    const attrs = attributes.data ?? [];
    const choices = attrs
      .map((a) => toChoice(a, v.attrs?.[String(a.attribute_id)], v.units?.[String(a.attribute_id)]))
      .filter((c): c is ShopeeAttributeChoice => !!c);
    const brand = brandOptions.find((b) => b.value === v.brand_id);
    const payload: ShopeePublishPayload = {
      category_id: v.category_id!,
      item_name: v.item_name,
      description: v.description,
      price: v.price,
      stock: v.stock,
      weight: v.weight,
      length: v.length,
      width: v.width,
      height: v.height,
      logistic_ids: v.logistic_ids,
      brand: { brand_id: v.brand_id ?? 0, original_brand_name: v.brand_id ? String(brand?.label ?? '') : 'NoBrand' },
      attributes: choices,
      item_status: v.item_status,
    };

    const doPublish = async () => {
      setSubmitting(true);
      try {
        const res = await shopeeApi.publish(productId!, payload);
        setResult(res);
        qc.invalidateQueries({ queryKey: ['shopee-draft', productId] });
      } catch (e) {
        message.error(apiErrorMessage(e, 'Đăng lên Shopee thất bại'), 10);
      } finally {
        setSubmitting(false);
      }
    };

    if (status.data?.env === 'live') {
      modal.confirm({
        title: draft.data?.linked ? 'Cập nhật sản phẩm trên shop Shopee thật?' : 'Đăng sản phẩm lên shop Shopee thật?',
        content: `"${v.item_name}" — ${v.price.toLocaleString('vi-VN')}đ, tồn kho ${v.stock}, ${
          v.item_status === 'NORMAL' ? 'hiển thị ngay' : 'đang ẩn'
        }.`,
        okText: 'Đăng',
        cancelText: 'Hủy',
        onOk: doPublish,
      });
    } else {
      await doPublish();
    }
  };

  const body = () => {
    if (status.isLoading || draft.isLoading) return <Spin style={{ display: 'block', margin: '40px auto' }} />;
    if (draft.error) return <Alert type="error" title={apiErrorMessage(draft.error)} />;
    // Chưa có Shopee Open Platform → đăng bằng extension tự điền form trên Kênh Người Bán
    if (!connected) return <ShopeeExtensionPanel draft={draft.data!} />;
    if (result) {
      return (
        <Result
          status="success"
          title={result.action === 'created' ? 'Đã đăng sản phẩm lên Shopee' : 'Đã cập nhật sản phẩm trên Shopee'}
          subTitle={`Item ID ${result.item_id} · ${result.images} ảnh`}
          extra={
            <a href={result.url} target="_blank" rel="noreferrer">
              <Button type="primary" icon={<ExportOutlined />} style={{ background: SHOPEE_ORANGE, borderColor: SHOPEE_ORANGE }}>
                Mở trên Kênh Người Bán
              </Button>
            </a>
          }
        />
      );
    }

    const d = draft.data!;
    const attrsLoading = !!categoryId && attributes.isLoading;
    return (
      <Form form={form} layout="vertical" requiredMark>
        {d.linked && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            title={
              <span>
                Sản phẩm đã có trên Shopee (Item ID {d.linked.item_id}) — bấm Cập nhật sẽ ghi đè thông tin.{' '}
                <a href={d.linked.url} target="_blank" rel="noreferrer">Xem trên Kênh Người Bán</a>
              </span>
            }
          />
        )}
        {d.warnings.map((w) => (
          <Alert key={w} type="warning" showIcon title={w} style={{ marginBottom: 8 }} />
        ))}

        <Space wrap size={6} style={{ marginBottom: 12 }}>
          {d.product.images.map((src) => (
            <Image key={src} src={resolveProductImageUrl(src)} width={56} height={56} style={{ objectFit: 'cover', borderRadius: 4 }} />
          ))}
          <Text type="secondary">{d.product.images.length}/9 ảnh sẽ được tải lên Shopee</Text>
        </Space>

        <Form.Item
          name="item_name"
          label="Tên sản phẩm trên Shopee"
          rules={[{ required: true }, { min: 10, message: 'Tối thiểu 10 ký tự' }, { max: NAME_MAX }]}
        >
          <Input showCount maxLength={NAME_MAX} />
        </Form.Item>
        <Form.Item
          name="description"
          label="Mô tả (Shopee chỉ nhận văn bản, ảnh/video trong mô tả bị bỏ)"
          rules={[{ required: true }, { min: 20, message: 'Tối thiểu 20 ký tự' }, { max: DESC_MAX }]}
        >
          <Input.TextArea rows={6} showCount maxLength={DESC_MAX} />
        </Form.Item>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="price" label="Giá bán (đ)" rules={[{ required: true }, { type: 'number', min: 1000, message: 'Tối thiểu 1.000đ' }]}>
              <InputNumber<number>
                style={{ width: '100%' }}
                min={0}
                step={1000}
                formatter={(x) => `${x ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                parser={(x) => Number((x ?? '').replace(/\./g, ''))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="stock" label="Tồn kho" rules={[{ required: true }]}>
              <InputNumber style={{ width: '100%' }} min={0} precision={0} />
            </Form.Item>
          </Col>
        </Row>

        <Divider titlePlacement="start" plain style={{ margin: '4px 0 12px' }}>Ngành hàng & thuộc tính</Divider>
        <Form.Item label="Ngành hàng Shopee" required>
          <Space.Compact style={{ width: '100%' }}>
            <Form.Item name="category_id" noStyle rules={[{ required: true, message: 'Chọn ngành hàng' }]}>
              <Select
                showSearch
                loading={categories.isLoading}
                options={categoryOptions}
                optionFilterProp="label"
                placeholder="Gõ để tìm, VD: wifi, router, mạng"
                onChange={onCategoryChange}
                notFoundContent={categories.error ? apiErrorMessage(categories.error) : undefined}
              />
            </Form.Item>
            <Button
              icon={<ReloadOutlined />}
              title="Tải lại danh sách ngành hàng"
              onClick={() => qc.fetchQuery({ queryKey: ['shopee-categories'], queryFn: () => shopeeApi.categories(true) })}
            />
          </Space.Compact>
        </Form.Item>

        {!!categoryId && (
          <>
            <Form.Item
              name="brand_id"
              label="Thương hiệu"
              rules={brands.data?.mandatory ? [{ required: true, message: 'Ngành hàng này bắt buộc thương hiệu' }] : undefined}
            >
              <Select showSearch loading={brands.isLoading} options={brandOptions} optionFilterProp="label" />
            </Form.Item>
            {attrsLoading && <Spin size="small" />}
            {attributes.error && <Alert type="error" title={apiErrorMessage(attributes.error)} style={{ marginBottom: 12 }} />}
            {attributes.data && (
              <Row gutter={12}>
                {attributes.data.map((a) => (
                  <Col span={12} key={a.attribute_id}>
                    <AttributeField attr={a} />
                  </Col>
                ))}
              </Row>
            )}
          </>
        )}

        <Divider titlePlacement="start" plain style={{ margin: '4px 0 12px' }}>Vận chuyển</Divider>
        <Row gutter={12}>
          <Col span={6}>
            <Form.Item name="weight" label="Cân nặng (kg)" rules={[{ required: true }]}>
              <InputNumber style={{ width: '100%' }} min={0.01} step={0.1} />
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
        <Form.Item name="logistic_ids" label="Đơn vị vận chuyển" rules={[{ required: true, message: 'Chọn ít nhất 1 đơn vị' }]}>
          <Select
            mode="multiple"
            loading={logistics.isLoading}
            options={(logistics.data ?? []).map((l) => ({ value: l.logistic_id, label: l.name }))}
            placeholder="Chỉ hiện các đơn vị đã bật trong shop"
          />
        </Form.Item>

        <Form.Item name="item_status" label="Trạng thái trên Shopee">
          <Radio.Group>
            <Radio value="UNLIST">Ẩn (kiểm tra trên Kênh Người Bán trước)</Radio>
            <Radio value="NORMAL">Hiển thị ngay</Radio>
          </Radio.Group>
        </Form.Item>
      </Form>
    );
  };

  return (
    <Modal
      open={open}
      onCancel={close}
      width={860}
      destroyOnHidden
      title={
        <Space>
          <Tag color={SHOPEE_ORANGE} style={{ margin: 0 }}>Shopee</Tag>
          <span>{draft.data ? `${draft.data.product.sku}` : 'Đăng sản phẩm'}</span>
          {status.data && (
            <Tag color={status.data.env === 'live' ? 'red' : 'blue'}>{status.data.env === 'live' ? 'LIVE' : 'TEST'}</Tag>
          )}
          {status.data?.shop && <Text type="secondary">{status.data.shop.shop_name}</Text>}
        </Space>
      }
      footer={
        result || !connected
          ? [<Button key="close" onClick={close}>Đóng</Button>]
          : [
              <Button key="cancel" onClick={close}>Hủy</Button>,
              <Button
                key="ok"
                type="primary"
                loading={submitting}
                disabled={!draft.data}
                style={{ background: SHOPEE_ORANGE, borderColor: SHOPEE_ORANGE }}
                onClick={submit}
              >
                {draft.data?.linked ? 'Cập nhật lên Shopee' : 'Đăng lên Shopee'}
              </Button>,
            ]
      }
    >
      {body()}
    </Modal>
  );
}
