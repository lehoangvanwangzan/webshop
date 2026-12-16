import * as cheerio from 'cheerio';

/* ─── Mô tả: Shopee chỉ nhận văn bản thuần ─── */

export const SHOPEE_DESC_MIN = 20;
export const SHOPEE_DESC_MAX = 3000;
export const SHOPEE_NAME_MAX = 120;

/**
 * HTML mô tả → văn bản thuần cho Shopee: tiêu đề viết hoa, đoạn văn cách dòng, danh sách có "- ".
 * Ảnh/video bị bỏ (Shopee không hiển thị HTML). Cắt ở ranh giới dòng nếu vượt giới hạn.
 */
export function htmlToShopeeText(html: string | null | undefined, max = SHOPEE_DESC_MAX): string {
  if (!html) return '';
  const $ = cheerio.load(`<div id="root">${html}</div>`);
  $('script, style, img, video, iframe').remove();
  $('br').replaceWith('\n');

  const lines: string[] = [];
  const text = (el: Parameters<typeof $>[0]) =>
    $(el).text().replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();

  $('#root')
    .find('h1, h2, h3, h4, h5, h6, p, li, blockquote, pre')
    .each((_, el) => {
      // Bỏ khối cha nếu đã lấy các khối con (VD <li><p>…</p></li>)
      if ($(el).find('p, li, h1, h2, h3, h4, h5, h6').length > 0) return;
      const t = text(el);
      if (!t) return;
      const tag = el.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) lines.push('', t.toUpperCase());
      else if (tag === 'li') lines.push(`- ${t}`);
      else lines.push(t);
    });

  // HTML không có thẻ khối (chỉ chữ)
  if (lines.length === 0) {
    const t = text($('#root').get(0)!);
    if (t) lines.push(t);
  }

  let out = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (out.length > max) {
    const cut = out.lastIndexOf('\n', max - 1);
    out = out.slice(0, cut > max * 0.6 ? cut : max).trim();
  }
  return out;
}

/* ─── Thuộc tính ngành hàng: chuẩn hoá 2 kiểu API của Shopee ─── */

export type AttributeInput = 'select' | 'multi_select' | 'combo' | 'multi_combo' | 'text';

export interface ShopeeAttribute {
  attribute_id: number;
  name: string;
  mandatory: boolean;
  input: AttributeInput;
  values: { value_id: number; name: string; unit?: string }[];
  /** Đơn vị cho phép (thuộc tính nhập số có đơn vị, VD "W", "GB") */
  units: string[];
}

const INPUT_BY_CODE: Record<string, AttributeInput> = {
  // get_attribute_tree: input_type dạng số
  '1': 'select',
  '2': 'combo',
  '3': 'text',
  '4': 'multi_select',
  '5': 'multi_combo',
  // get_attributes: input_type dạng chữ
  DROP_DOWN: 'select',
  SINGLE_DROP_DOWN: 'select',
  COMBO_BOX: 'combo',
  SINGLE_COMBO_BOX: 'combo',
  TEXT_FILED: 'text',
  TEXT_FIELD: 'text',
  FREE_TEXT_FILED: 'text',
  MULTIPLE_SELECT: 'multi_select',
  MULTI_DROP_DOWN: 'multi_select',
  MULTIPLE_SELECT_COMBO_BOX: 'multi_combo',
  MULTI_COMBO_BOX: 'multi_combo',
};

const pickName = (o: any, lang = 'vi'): string =>
  o?.multi_lang?.find?.((m: any) => m?.language === lang)?.value ||
  o?.display_attribute_name ||
  o?.display_value_name ||
  o?.name ||
  o?.original_attribute_name ||
  o?.original_value_name ||
  '';

/** Nhận `response` của get_attribute_tree hoặc get_attributes, trả danh sách thống nhất */
export function normalizeAttributes(response: any): ShopeeAttribute[] {
  const raw: any[] =
    response?.list?.[0]?.attribute_tree ?? // get_attribute_tree
    response?.attribute_list ?? // get_attributes
    [];

  return raw
    .filter((a) => a && a.attribute_id)
    .map((a) => {
      const info = a.attribute_info ?? a;
      const inputCode = String(info.input_type ?? a.input_type ?? 'TEXT_FILED');
      return {
        attribute_id: Number(a.attribute_id),
        name: pickName(a) || `#${a.attribute_id}`,
        mandatory: Boolean(a.mandatory ?? a.is_mandatory),
        input: INPUT_BY_CODE[inputCode] ?? 'text',
        values: (a.attribute_value_list ?? [])
          .filter((v: any) => v && v.value_id !== undefined)
          .map((v: any) => ({
            value_id: Number(v.value_id),
            name: pickName(v),
            ...(v.value_unit ? { unit: String(v.value_unit) } : {}),
          })),
        units: (info.attribute_unit_list ?? info.attribute_unit ?? []).map(String),
      };
    })
    .sort((x, y) => Number(y.mandatory) - Number(x.mandatory));
}

/* ─── Ngành hàng: cây → danh sách lá kèm đường dẫn ─── */

export interface ShopeeCategory {
  category_id: number;
  name: string;
  /** VD "Máy tính & Laptop > Thiết bị mạng > Bộ phát wifi" */
  path: string;
}

export function flattenCategories(list: any[]): ShopeeCategory[] {
  const byId = new Map<number, any>(list.map((c) => [Number(c.category_id), c]));
  const nameOf = (c: any) => c.display_category_name || c.original_category_name || `#${c.category_id}`;
  const pathOf = (c: any): string => {
    const parts: string[] = [];
    for (let cur = c, guard = 0; cur && guard < 10; guard++) {
      parts.unshift(nameOf(cur));
      cur = cur.parent_category_id ? byId.get(Number(cur.parent_category_id)) : null;
    }
    return parts.join(' > ');
  };
  return list
    .filter((c) => !c.has_children)
    .map((c) => ({ category_id: Number(c.category_id), name: nameOf(c), path: pathOf(c) }))
    .sort((a, b) => a.path.localeCompare(b.path, 'vi'));
}

/* ─── Thuộc tính người dùng chọn → attribute_list của add_item ─── */

export interface AttributeChoice {
  attribute_id: number;
  /** Giá trị có sẵn (value_id) */
  value_ids?: number[];
  /** Giá trị tự nhập (combo/text) */
  text?: string;
  unit?: string;
}

export function buildAttributeList(choices: AttributeChoice[]) {
  return choices
    .map((c) => {
      const values: { value_id: number; original_value_name?: string; value_unit?: string }[] = [];
      for (const id of c.value_ids ?? []) if (id > 0) values.push({ value_id: id });
      const text = c.text?.trim();
      if (text) values.push({ value_id: 0, original_value_name: text, ...(c.unit ? { value_unit: c.unit } : {}) });
      return { attribute_id: c.attribute_id, attribute_value_list: values };
    })
    .filter((a) => a.attribute_value_list.length > 0);
}

/** Thuộc tính bắt buộc chưa có giá trị → trả về tên để báo lỗi trước khi gọi Shopee */
export function missingMandatory(attrs: ShopeeAttribute[], choices: AttributeChoice[]): string[] {
  const filled = new Set(buildAttributeList(choices).map((a) => a.attribute_id));
  return attrs.filter((a) => a.mandatory && !filled.has(a.attribute_id)).map((a) => a.name);
}
