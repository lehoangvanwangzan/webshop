import { createHmac } from 'crypto';
import { ShopeeClient, shopeeSign } from './shopee-client';
import {
  buildAttributeList,
  flattenCategories,
  htmlToShopeeText,
  missingMandatory,
  normalizeAttributes,
} from './shopee-mapper';

describe('shopeeSign', () => {
  const key = 'partner-key';
  it('ký API cấp partner = partner_id + path + timestamp', () => {
    const expected = createHmac('sha256', key).update('1001/api/v2/shop/auth_partner1700000000').digest('hex');
    expect(shopeeSign(key, 1001, '/api/v2/shop/auth_partner', 1700000000)).toBe(expected);
  });

  it('ký API cấp shop thêm access_token + shop_id', () => {
    const expected = createHmac('sha256', key)
      .update('1001/api/v2/product/add_item1700000000tok123456')
      .digest('hex');
    expect(shopeeSign(key, 1001, '/api/v2/product/add_item', 1700000000, { accessToken: 'tok', shopId: 123456 })).toBe(
      expected,
    );
  });

  it('signedUrl có đủ tham số và dùng host test', () => {
    const url = new URL(
      new ShopeeClient({ partnerId: 1001, partnerKey: key, env: 'test' }).signedUrl(
        '/api/v2/product/get_category',
        { shopId: 5, accessToken: 'abc' },
        { language: 'vi' },
      ),
    );
    expect(url.host).toBe('partner.test-stable.shopeemobile.com');
    for (const k of ['partner_id', 'timestamp', 'sign', 'access_token', 'shop_id', 'language']) {
      expect(url.searchParams.get(k)).toBeTruthy();
    }
  });
});

describe('htmlToShopeeText', () => {
  it('tiêu đề viết hoa, danh sách có gạch đầu dòng, bỏ ảnh/video', () => {
    const html =
      '<h2>Tính năng</h2><p>Wi-Fi 5 tốc độ cao</p><p><img src="/a.jpg"></p>' +
      '<ul><li>2 băng tần</li><li><p>PoE</p></li></ul><p><video src="x.mp4"></video></p>';
    expect(htmlToShopeeText(html)).toBe('TÍNH NĂNG\nWi-Fi 5 tốc độ cao\n- 2 băng tần\nPoE');
  });

  it('văn bản không có thẻ khối vẫn giữ lại', () => {
    expect(htmlToShopeeText('Chỉ có chữ')).toBe('Chỉ có chữ');
  });

  it('cắt theo ranh giới dòng khi quá dài', () => {
    const html = Array.from({ length: 50 }, (_, i) => `<p>Dòng số ${i} ${'x'.repeat(80)}</p>`).join('');
    const out = htmlToShopeeText(html, 1000);
    expect(out.length).toBeLessThanOrEqual(1000);
    expect(out.endsWith('x')).toBe(true);
  });

  it('rỗng → chuỗi rỗng', () => {
    expect(htmlToShopeeText(null)).toBe('');
  });
});

describe('normalizeAttributes', () => {
  it('đọc dạng get_attribute_tree, bắt buộc lên đầu', () => {
    const res = {
      list: [
        {
          attribute_tree: [
            { attribute_id: 1, mandatory: false, name: 'Màu', attribute_info: { input_type: 1 } },
            {
              attribute_id: 2,
              mandatory: true,
              multi_lang: [{ language: 'vi', value: 'Chuẩn Wi-Fi' }],
              attribute_info: { input_type: 2, attribute_unit_list: ['GHz'] },
              attribute_value_list: [{ value_id: 9, multi_lang: [{ language: 'vi', value: 'Wi-Fi 6' }] }],
            },
          ],
        },
      ],
    };
    const out = normalizeAttributes(res);
    expect(out[0]).toEqual({
      attribute_id: 2,
      name: 'Chuẩn Wi-Fi',
      mandatory: true,
      input: 'combo',
      values: [{ value_id: 9, name: 'Wi-Fi 6' }],
      units: ['GHz'],
    });
    expect(out[1].input).toBe('select');
  });

  it('đọc dạng get_attributes (input_type chữ)', () => {
    const out = normalizeAttributes({
      attribute_list: [
        {
          attribute_id: 7,
          is_mandatory: true,
          display_attribute_name: 'Xuất xứ',
          input_type: 'TEXT_FILED',
          attribute_value_list: [],
        },
      ],
    });
    expect(out).toEqual([{ attribute_id: 7, name: 'Xuất xứ', mandatory: true, input: 'text', values: [], units: [] }]);
  });
});

describe('flattenCategories', () => {
  it('chỉ lấy ngành hàng lá, kèm đường dẫn', () => {
    const out = flattenCategories([
      { category_id: 1, display_category_name: 'Máy tính', has_children: true, parent_category_id: 0 },
      { category_id: 2, display_category_name: 'Thiết bị mạng', has_children: true, parent_category_id: 1 },
      { category_id: 3, display_category_name: 'Bộ phát wifi', has_children: false, parent_category_id: 2 },
    ]);
    expect(out).toEqual([{ category_id: 3, name: 'Bộ phát wifi', path: 'Máy tính > Thiết bị mạng > Bộ phát wifi' }]);
  });
});

describe('buildAttributeList / missingMandatory', () => {
  it('ghép value_id có sẵn và giá trị tự nhập, bỏ thuộc tính trống', () => {
    expect(
      buildAttributeList([
        { attribute_id: 1, value_ids: [9, 0] },
        { attribute_id: 2, text: ' 1200 ', unit: 'Mbps' },
        { attribute_id: 3, text: '  ' },
      ]),
    ).toEqual([
      { attribute_id: 1, attribute_value_list: [{ value_id: 9 }] },
      { attribute_id: 2, attribute_value_list: [{ value_id: 0, original_value_name: '1200', value_unit: 'Mbps' }] },
    ]);
  });

  it('báo tên thuộc tính bắt buộc còn thiếu', () => {
    const attrs = [
      { attribute_id: 1, name: 'A', mandatory: true, input: 'select' as const, values: [], units: [] },
      { attribute_id: 2, name: 'B', mandatory: true, input: 'text' as const, values: [], units: [] },
      { attribute_id: 3, name: 'C', mandatory: false, input: 'text' as const, values: [], units: [] },
    ];
    expect(missingMandatory(attrs, [{ attribute_id: 1, value_ids: [5] }, { attribute_id: 2, text: '' }])).toEqual(['B']);
  });
});
