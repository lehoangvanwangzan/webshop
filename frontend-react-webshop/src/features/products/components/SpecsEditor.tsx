import { useState } from 'react';
import { Button, Form, Input, Modal, App } from 'antd';
import type { FormInstance } from 'antd';
import { PlusOutlined, DeleteOutlined, SnippetsOutlined, HolderOutlined } from '@ant-design/icons';
import type { ProductSpec } from '../types/products.types';
import { parseSpecText } from '../utils/specs';

/** Khung nhập bảng thông số kỹ thuật trong form sản phẩm (Form.List "specs") */
export function SpecsEditor({ form }: { form: FormInstance }) {
  const { message } = App.useApp();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const applyPaste = (mode: 'append' | 'replace') => {
    const parsed = parseSpecText(pasteText);
    if (parsed.length === 0) {
      message.warning('Không đọc được dòng nào. Mỗi dòng cần dạng "Tên: Giá trị" hoặc 2 cột cách nhau bằng Tab.');
      return;
    }
    const current: ProductSpec[] = (form.getFieldValue('specs') ?? []).filter((s: ProductSpec) => s?.name);
    form.setFieldValue('specs', mode === 'append' ? [...current, ...parsed] : parsed);
    message.success(`Đã thêm ${parsed.length} dòng thông số`);
    setPasteText('');
    setPasteOpen(false);
  };

  return (
    <>
      <Form.List name="specs">
        {(fields, { add, remove, move }) => (
          <div className="space-y-2">
            {fields.length === 0 && (
              <p className="text-sm text-slate-400 m-0">
                Chưa có thông số. Thông số giúp khách so sánh sản phẩm và hiển thị ở trang chi tiết.
              </p>
            )}
            {fields.map(({ key, name }, index) => (
              <div key={key} className="flex items-start gap-2">
                <div className="flex flex-col pt-1">
                  <Button
                    type="text"
                    size="small"
                    icon={<HolderOutlined />}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                    title="Đưa lên trên"
                    aria-label="Đưa dòng này lên trên"
                  />
                </div>
                <Form.Item name={[name, 'name']} className="mb-0 w-2/5" rules={[{ required: true, whitespace: true, message: 'Nhập tên' }]}>
                  <Input placeholder="VD: Chuẩn Wi-Fi" maxLength={150} />
                </Form.Item>
                <Form.Item name={[name, 'value']} className="mb-0 flex-1" rules={[{ required: true, whitespace: true, message: 'Nhập giá trị' }]}>
                  <Input placeholder="VD: Wi-Fi 6 (802.11ax)" maxLength={1000} />
                </Form.Item>
                <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} aria-label="Xoá dòng" />
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button icon={<PlusOutlined />} onClick={() => add({ name: '', value: '' })}>
                Thêm dòng
              </Button>
              <Button icon={<SnippetsOutlined />} onClick={() => setPasteOpen(true)}>
                Dán nhanh cả bảng
              </Button>
            </div>
          </div>
        )}
      </Form.List>

      <Modal
        title="Dán bảng thông số"
        open={pasteOpen}
        onCancel={() => setPasteOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setPasteOpen(false)}>Huỷ</Button>,
          <Button key="replace" onClick={() => applyPaste('replace')}>Thay toàn bộ</Button>,
          <Button key="append" type="primary" onClick={() => applyPaste('append')}>Thêm vào cuối</Button>,
        ]}
      >
        <p className="text-sm text-slate-500">
          Mỗi dòng một thông số, dạng <code>Tên: Giá trị</code>, hoặc copy nguyên bảng 2 cột từ Excel / website.
        </p>
        <Input.TextArea
          rows={10}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder={'Chuẩn Wi-Fi: Wi-Fi 6 (802.11ax)\nCổng mạng: 1 x 2.5GbE\nSố người dùng: 256'}
        />
      </Modal>
    </>
  );
}
