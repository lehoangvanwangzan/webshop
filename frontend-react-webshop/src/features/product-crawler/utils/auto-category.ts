/**
 * Tự chọn danh mục shop cho sản phẩm cào về.
 * Danh mục shop có dạng "Loại thiết bị → Hãng" (VD Bộ phát Wifi → Wifi Grandstream), nên:
 *   1. đoán loại thiết bị từ nhóm + model trên trang hãng → danh mục cha
 *   2. trong danh mục cha, chọn danh mục con có tên hãng.
 * Luật so theo TÊN danh mục (không theo id) để vẫn đúng khi danh mục được tạo lại.
 */

export interface CategoryNode {
  id: number;
  name: string;
  children?: { id: number; name: string }[];
}

export interface CategoryGuess {
  category_id: number;
  child_category_id: number | null;
  label: string;
}

/** Bỏ dấu, chữ thường, gộp khoảng trắng */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

interface Rule {
  /** So với "nhóm + model" đã bỏ dấu */
  match: RegExp;
  /** Danh mục cha (theo tên đã bỏ dấu) */
  parent: RegExp;
  /** Danh mục con cố định (VD "Module & Phụ kiện quang"); bỏ trống = chọn theo hãng */
  child?: RegExp;
}

/** Thứ tự quan trọng: luật cụ thể đứng trước */
const RULES: Rule[] = [
  // Thiết bị công nghiệp
  { match: /\bindustrial\b|cong nghiep/, parent: /cong nghiep/, child: /switch/ },
  // Quang: module SFP, bộ chia, ONU
  {
    match: /optical|transceiver|\bsfp|gbic|module quang|splitter|\bonu\b|xpon|\bf (sm|mm)\d/,
    parent: /phu kien/,
    child: /quang/,
  },
  // Phần mềm / bản quyền
  { match: /phan mem|license|\bgdms\b|quan ly wifi|network manager|identity manager/, parent: /phu kien/, child: /license/ },
  // Bộ nguồn / adapter PoE (VD POE5060WMG, RG-POE-AF15)
  { match: /\bpoe ?\d{3,}|\brg ?poe|injector|adapter|nguon poe/, parent: /phu kien/, child: /adapter|nguon/ },
  { match: /firewall|tuong lua/, parent: /firewall/ },
  { match: /switch|chuyen mach/, parent: /switch/ },
  {
    match: /wi ?fi|\bap\b|access point|wireless|bridge|mesh|extender|\bptp\b|ptmp|phat wifi|\bgwn76\d|\brg (r|e)ap/,
    parent: /wifi/,
  },
  { match: /router|can bang tai|load balanc|gateway|\beg series|\bnbr\b|\bgwn70\d|\bgcc\d/, parent: /can bang tai|router/ },
  // Model switch không có chữ "switch" trong nhóm
  { match: /\bgwn7[78]\d|\brg (es|nbs|cs)\d/, parent: /switch/ },
];

export function guessCategory(
  tree: CategoryNode[],
  brandName: string | undefined,
  row: { group: string; group_label: string; model_hint: string },
): CategoryGuess | null {
  const text = norm(`${row.group_label} ${row.group.replace(/[-/]/g, ' ')} ${row.model_hint}`);
  const brand = brandName ? norm(brandName) : '';

  for (const rule of RULES) {
    if (!rule.match.test(text)) continue;
    const parent = tree.find((c) => rule.parent.test(norm(c.name)));
    if (!parent) continue;
    const children = parent.children ?? [];
    const child =
      (rule.child && children.find((c) => rule.child!.test(norm(c.name)))) ||
      (!rule.child && brand ? children.find((c) => norm(c.name).split(' ').includes(brand)) : undefined) ||
      null;
    return {
      category_id: parent.id,
      child_category_id: child?.id ?? null,
      label: child ? `${parent.name} › ${child.name}` : parent.name,
    };
  }
  return null;
}
