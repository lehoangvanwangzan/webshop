import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App, Button, Checkbox, Form, Image, Input, InputNumber, Modal, Progress, Select, Spin, Table, Tag, Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CloudDownloadOutlined, EyeOutlined, ReloadOutlined, StopOutlined, ArrowLeftOutlined, LinkOutlined, PictureOutlined,
} from '@ant-design/icons';
import { PageLayout } from '@shared/components/PageLayout';
import { COLORS } from '@shared/constants/colors';
import { ROUTES } from '@routes/routes';
import { useCategories } from '@features/categories/hooks/useCategories';
import { useBrands } from '@features/brands/hooks/useBrands';
import {
  productCrawlerApi, apiErrorMessage,
  type CrawlListRow, type CrawledProduct, type CrawlImportPayload, type CrawlerSource,
} from '../api/product-crawler.api';
import { guessCategory, type CategoryGuess } from '../utils/auto-category';

interface ImportSettings {
  /** Chọn danh mục theo nhóm/model của từng sản phẩm; category_id/child_category_id thành mặc định khi không đoán được */
  auto_category: boolean;
  category_id?: number;
  child_category_id?: number | null;
  brand_id?: number | null;
  price: number;
  stock: number;
  is_active: number;
  warranty_months: number;
  update_existing: boolean;
  download_images: boolean;
}

type RowResult =
  | { state: 'running' }
  | { state: 'created' | 'updated' | 'skipped'; product_id: number; images: number; warnings: string[] }
  | { state: 'error'; message: string };

const RESULT_TAG: Record<string, { color: string; label: string }> = {
  running: { color: 'processing', label: 'Đang nhập…' },
  created: { color: 'success', label: 'Đã tạo' },
  updated: { color: 'blue', label: 'Đã cập nhật' },
  skipped: { color: 'default', label: 'Bỏ qua (đã có)' },
  error: { color: 'error', label: 'Lỗi' },
};

const NO_ROWS: CrawlListRow[] = [];
const NO_SOURCES: CrawlerSource[] = [];

export function AdminProductCrawlerPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<ImportSettings>();

  const [source, setSource] = useState<string>();
  const [groupFilter, setGroupFilter] = useState<string>();
  const [search, setSearch] = useState('');
  const [hideExisting, setHideExisting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, RowResult>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const stopRef = useRef(false);

  const [previewUrl, setPreviewUrl] = useState<string>();
  const [pager, setPager] = useState({ current: 1, pageSize: 20 });
  /** Ảnh đại diện lấy thêm ở trình duyệt (bổ sung cho row.thumbnail có sẵn từ server) */
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const thumbPending = useRef(new Set<string>());

  /* ─── Dữ liệu ─── */
  const { data: sources = NO_SOURCES } = useQuery({ queryKey: ['crawler-sources'], queryFn: productCrawlerApi.sources });
  const { data: categoryTree = [] } = useCategories();
  const { data: brands = [] } = useBrands();

  const listQuery = useQuery({
    queryKey: ['crawler-list', source],
    queryFn: () => productCrawlerApi.list(source!),
    enabled: !!source,
    staleTime: 5 * 60 * 1000,
  });
  const rows = listQuery.data ?? NO_ROWS;

  const previewQuery = useQuery({
    queryKey: ['crawler-preview', source, previewUrl],
    queryFn: () => productCrawlerApi.preview(source!, previewUrl!),
    enabled: !!source && !!previewUrl,
    retry: false,
  });

  // Chọn sẵn nguồn đầu tiên và thương hiệu khớp tên hãng
  useEffect(() => {
    if (!source && sources.length > 0) setSource(sources[0].code);
  }, [sources, source]);
  // Thương hiệu đi theo trang hãng đang chọn
  useEffect(() => {
    const s = sources.find((x) => x.code === source);
    if (s) form.setFieldValue('brand_id', s.suggested_brand_id ?? null);
  }, [source, sources, form]);

  /** Đổi trang hãng → xoá lựa chọn và kết quả của nguồn cũ */
  const changeSource = (code: string) => {
    setSource(code);
    setSelected([]);
    setResults({});
    setGroupFilter(undefined);
    setProgress({ done: 0, total: 0 });
    setPager((p) => ({ ...p, current: 1 }));
  };

  const selectedCategoryId = Form.useWatch('category_id', form);
  const autoCategory = Form.useWatch('auto_category', form) ?? true;
  const brandName = sources.find((s) => s.code === source)?.brand_name;
  /** Danh mục đoán cho từng sản phẩm (theo url) */
  const guesses = useMemo(() => {
    const map = new Map<string, CategoryGuess | null>();
    rows.forEach((r) => map.set(r.url, guessCategory(categoryTree, brandName, r)));
    return map;
  }, [rows, categoryTree, brandName]);
  const childOptions = useMemo(
    () => (categoryTree.find((c) => c.id === selectedCategoryId)?.children ?? []).map((c) => ({ value: c.id, label: c.name })),
    [categoryTree, selectedCategoryId],
  );
  useEffect(() => {
    form.setFieldValue('child_category_id', null);
  }, [selectedCategoryId, form]);

  const groupOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    rows.forEach((r) => {
      const g = map.get(r.group) ?? { label: r.group_label, count: 0 };
      g.count++;
      map.set(r.group, g);
    });
    return [...map.entries()].map(([value, g]) => ({ value, label: `${g.label} (${g.count})` }));
  }, [rows]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!groupFilter || r.group === groupFilter) &&
        (!hideExisting || !r.existing_product) &&
        (!q || r.model_hint.toLowerCase().includes(q) || r.url.toLowerCase().includes(q)),
    );
  }, [rows, groupFilter, hideExisting, search]);

  /* ─── Ảnh đại diện: chỉ lấy cho các dòng đang hiển thị ─── */
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / pager.pageSize));
  const currentPage = Math.min(pager.current, pageCount);
  const pageRows = useMemo(
    () => visibleRows.slice((currentPage - 1) * pager.pageSize, currentPage * pager.pageSize),
    [visibleRows, currentPage, pager.pageSize],
  );
  const thumbOf = (r: CrawlListRow): string | null | undefined => (r.url in thumbs ? thumbs[r.url] : r.thumbnail);

  useEffect(() => {
    if (!source) return;
    const missing = pageRows
      .filter((r) => r.thumbnail === undefined && !(r.url in thumbs) && !thumbPending.current.has(r.url))
      .map((r) => r.url);
    if (!missing.length) return;
    missing.forEach((u) => thumbPending.current.add(u));
    for (let i = 0; i < missing.length; i += 30) {
      const chunk = missing.slice(i, i + 30);
      productCrawlerApi
        .thumbnails(source, chunk)
        .then((res) => setThumbs((t) => ({ ...t, ...Object.fromEntries(chunk.map((u) => [u, res[u] ?? null])) })))
        .catch(() => setThumbs((t) => ({ ...t, ...Object.fromEntries(chunk.map((u) => [u, null])) })))
        .finally(() => chunk.forEach((u) => thumbPending.current.delete(u)));
    }
  }, [source, pageRows, thumbs]);

  /* ─── Nhập hàng loạt: từng sản phẩm một để hiện tiến độ và không quá tải trang hãng ─── */
  const runImport = async () => {
    let settings: ImportSettings;
    try {
      settings = await form.validateFields();
    } catch {
      message.warning('Chọn danh mục trước khi nhập');
      return;
    }
    if (!source || selected.length === 0) return;

    stopRef.current = false;
    setRunning(true);
    setProgress({ done: 0, total: selected.length });
    let ok = 0;
    let fail = 0;

    for (const [i, url] of selected.entries()) {
      if (stopRef.current) break;
      setResults((r) => ({ ...r, [url]: { state: 'running' } }));
      const { auto_category, ...base } = settings;
      const guess = auto_category ? guesses.get(url) : null;
      const category_id = guess?.category_id ?? settings.category_id;
      if (!category_id) {
        fail++;
        setResults((r) => ({ ...r, [url]: { state: 'error', message: 'Không đoán được danh mục — chọn "Danh mục mặc định" rồi nhập lại' } }));
        setProgress({ done: i + 1, total: selected.length });
        continue;
      }
      const payload: CrawlImportPayload = {
        source,
        url,
        ...base,
        category_id,
        child_category_id: guess ? guess.child_category_id : settings.child_category_id,
      };
      try {
        const res = await productCrawlerApi.importOne(payload);
        ok++;
        setResults((r) => ({
          ...r,
          [url]: { state: res.status, product_id: res.product_id, images: res.images_saved, warnings: res.warnings },
        }));
      } catch (e) {
        fail++;
        setResults((r) => ({ ...r, [url]: { state: 'error', message: apiErrorMessage(e) } }));
      }
      setProgress({ done: i + 1, total: selected.length });
    }

    setRunning(false);
    qc.invalidateQueries({ queryKey: ['products'] });
    listQuery.refetch();
    if (stopRef.current) message.info(`Đã dừng. Thành công ${ok}, lỗi ${fail}.`);
    else if (fail === 0) message.success(`Đã nhập xong ${ok} sản phẩm`);
    else message.warning(`Xong: thành công ${ok}, lỗi ${fail}. Xem cột Kết quả.`);
  };

  /* ─── Bảng ─── */
  const columns: ColumnsType<CrawlListRow> = [
    {
      title: 'Ảnh',
      key: 'thumb',
      width: 76,
      render: (_, r) => {
        const t = thumbOf(r);
        if (t === undefined) return <div className="w-14 h-14 rounded bg-slate-100 animate-pulse" />;
        if (!t)
          return (
            <div className="w-14 h-14 rounded bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-300">
              <PictureOutlined />
            </div>
          );
        return (
          <Image
            src={t}
            width={56}
            height={56}
            loading="lazy"
            alt={r.model_hint}
            style={{ objectFit: 'contain', background: '#fff', borderRadius: 6, border: '1px solid #e2e8f0' }}
          />
        );
      },
    },
    {
      title: 'Model',
      dataIndex: 'model_hint',
      width: 260,
      render: (m: string, r) => (
        <a href={r.url} target="_blank" rel="noreferrer" className="font-medium">
          {m} <LinkOutlined className="text-xs" />
        </a>
      ),
    },
    { title: 'Nhóm trên trang hãng', dataIndex: 'group_label', ellipsis: true },
    ...(autoCategory
      ? [
          {
            title: 'Danh mục trong shop',
            key: 'category',
            width: 260,
            ellipsis: true,
            render: (_: unknown, r: CrawlListRow) => {
              const g = guesses.get(r.url);
              return g ? (
                <Tooltip title={g.label}>
                  <Tag color="blue">{g.label}</Tag>
                </Tooltip>
              ) : (
                <Tooltip title="Không đoán được loại thiết bị — sẽ dùng Danh mục mặc định">
                  <Tag color="orange">Dùng mặc định</Tag>
                </Tooltip>
              );
            },
          },
        ]
      : []),
    {
      title: 'Trong shop',
      dataIndex: 'existing_product',
      width: 220,
      render: (p: CrawlListRow['existing_product']) =>
        p ? (
          <Tooltip title={p.name}>
            <Tag color="green">Đã có · {p.sku}</Tag>
          </Tooltip>
        ) : (
          <Tag>Chưa có</Tag>
        ),
    },
    {
      title: 'Kết quả',
      key: 'result',
      width: 200,
      render: (_, r) => {
        const res = results[r.url];
        if (!res) return null;
        const tag = <Tag color={RESULT_TAG[res.state].color}>{RESULT_TAG[res.state].label}</Tag>;
        if (res.state === 'error') return <Tooltip title={res.message}>{tag}</Tooltip>;
        if (res.state === 'running') return tag;
        const tip = [`${res.images} ảnh`, ...res.warnings].join('\n');
        return (
          <Tooltip title={<span className="whitespace-pre-line">{tip}</span>}>
            {tag}
          </Tooltip>
        );
      },
    },
    {
      title: '',
      key: 'actions',
      width: 110,
      render: (_, r) => (
        <Button size="small" icon={<EyeOutlined />} onClick={() => setPreviewUrl(r.url)}>
          Xem trước
        </Button>
      ),
    },
  ];

  const currentSource = sources.find((s) => s.code === source);

  return (
    <PageLayout
      title="Cào sản phẩm từ trang hãng"
      subtitle="Lấy tên, mô tả, thông số kỹ thuật và ảnh từ website nhà sản xuất"
      action={
        <Link to={ROUTES.ADMIN_PRODUCTS}>
          <Button icon={<ArrowLeftOutlined />}>Quản lý sản phẩm</Button>
        </Link>
      }
    >
      {/* Nguồn + cài đặt nhập */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-4">
        <div className="flex flex-wrap items-end gap-3 mb-4">
          <div>
            <div className="text-sm text-slate-600 mb-1">Trang hãng</div>
            <Select
              style={{ width: 220 }}
              value={source}
              onChange={changeSource}
              options={sources.map((s) => ({ value: s.code, label: s.name }))}
              disabled={running}
            />
          </div>
          {currentSource && (
            <a href={currentSource.home_url} target="_blank" rel="noreferrer" className="text-sm pb-1">
              {currentSource.home_url}
            </a>
          )}
          <Button
            icon={<ReloadOutlined />}
            loading={listQuery.isFetching}
            disabled={running || !source}
            onClick={async () => {
              try {
                const fresh = await productCrawlerApi.list(source!, true);
                qc.setQueryData(['crawler-list', source], fresh);
              } catch (e) {
                message.error(apiErrorMessage(e));
              }
            }}
          >
            Tải lại danh sách
          </Button>
        </div>

        <Form
          form={form}
          layout="vertical"
          disabled={running}
          initialValues={{
            auto_category: true, price: 0, stock: 0, is_active: 0, warranty_months: 12, update_existing: false, download_images: true,
          }}
        >
          <Form.Item
            name="auto_category"
            valuePropName="checked"
            className="mb-2"
            tooltip="Đoán loại thiết bị từ nhóm/model trên trang hãng (Wifi, Switch, Cân bằng tải, Module quang…) rồi chọn danh mục con theo tên hãng. Xem cột “Danh mục trong shop”."
          >
            <Checkbox>Tự động chọn danh mục theo từng sản phẩm</Checkbox>
          </Form.Item>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4">
            <Form.Item
              name="category_id"
              label={autoCategory ? 'Danh mục mặc định' : 'Danh mục'}
              tooltip={autoCategory ? 'Chỉ dùng cho sản phẩm không đoán được danh mục' : undefined}
              rules={[{ required: !autoCategory, message: 'Chọn danh mục' }]}
            >
              <Select
                showSearch
                allowClear={autoCategory}
                optionFilterProp="label"
                placeholder={autoCategory ? 'Không bắt buộc' : 'Chọn danh mục'}
                options={categoryTree.map((c) => ({ value: c.id, label: c.name }))}
              />
            </Form.Item>
            <Form.Item name="child_category_id" label={autoCategory ? 'Danh mục con mặc định' : 'Danh mục con'}>
              <Select
                allowClear
                placeholder={childOptions.length ? 'Không bắt buộc' : selectedCategoryId ? 'Danh mục này chưa có danh mục con' : 'Không bắt buộc'}
                options={childOptions}
                disabled={running || childOptions.length === 0}
              />
            </Form.Item>
            <Form.Item name="brand_id" label="Thương hiệu">
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Chọn thương hiệu"
                options={brands.map((b) => ({ value: b.id, label: b.name }))}
              />
            </Form.Item>
            <Form.Item name="price" label="Giá bán mặc định" tooltip="Trang hãng không có giá — nhập 0 rồi sửa từng sản phẩm sau">
              <InputNumber min={0} step={10000} className="w-full" addonAfter="₫"
                formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                parser={(v) => Number((v ?? '').replace(/\./g, '')) as 0}
              />
            </Form.Item>
            <Form.Item name="stock" label="Tồn kho mặc định">
              <InputNumber min={0} className="w-full" />
            </Form.Item>
            <Form.Item name="warranty_months" label="Bảo hành (tháng)">
              <InputNumber min={0} max={120} className="w-full" />
            </Form.Item>
            <Form.Item name="is_active" label="Trạng thái sau khi nhập">
              <Select
                options={[
                  { value: 0, label: 'Ẩn — kiểm tra & nhập giá rồi mới bán' },
                  { value: 1, label: 'Hiển thị ngay' },
                ]}
              />
            </Form.Item>
            <Form.Item name="download_images" valuePropName="checked" label=" ">
              <Checkbox>Tải ảnh về máy chủ (tối đa 9 ảnh)</Checkbox>
            </Form.Item>
            <Form.Item
              name="update_existing"
              valuePropName="checked"
              label=" "
              tooltip="Chỉ cập nhật tên, mô tả, thông số. Giữ nguyên giá, tồn kho, danh mục và ảnh đã có."
            >
              <Checkbox>Cập nhật sản phẩm đã có (trùng SKU)</Checkbox>
            </Form.Item>
          </div>
        </Form>
      </div>

      {/* Danh sách sản phẩm trên trang hãng */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Input.Search
            allowClear
            placeholder="Tìm model…"
            style={{ width: 220 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Tất cả nhóm"
            style={{ width: 320 }}
            value={groupFilter}
            onChange={setGroupFilter}
            options={groupOptions}
          />
          <Checkbox checked={hideExisting} onChange={(e) => setHideExisting(e.target.checked)}>
            Ẩn sản phẩm đã có
          </Checkbox>
          <div className="flex-1" />
          <span className="text-sm text-slate-500">
            {rows.length} sản phẩm · đã chọn {selected.length}
          </span>
          {running ? (
            <Button danger icon={<StopOutlined />} onClick={() => (stopRef.current = true)}>
              Dừng
            </Button>
          ) : (
            <Button
              type="primary"
              icon={<CloudDownloadOutlined />}
              disabled={selected.length === 0}
              style={selected.length ? { background: COLORS.primary, borderColor: COLORS.primary } : undefined}
              onClick={runImport}
            >
              Nhập {selected.length || ''} sản phẩm đã chọn
            </Button>
          )}
        </div>

        {progress.total > 0 && (
          <Progress
            percent={Math.round((progress.done / progress.total) * 100)}
            format={() => `${progress.done}/${progress.total}`}
            status={running ? 'active' : 'normal'}
            className="mb-3"
          />
        )}

        {listQuery.isError && (
          <div className="text-red-600 mb-3">Không tải được danh sách: {apiErrorMessage(listQuery.error)}</div>
        )}

        <Table
          rowKey="url"
          size="small"
          loading={listQuery.isLoading}
          columns={columns}
          dataSource={visibleRows}
          pagination={{
            current: currentPage,
            pageSize: pager.pageSize,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100, 300],
            onChange: (current, pageSize) => setPager({ current, pageSize }),
          }}
          rowSelection={{
            selectedRowKeys: selected,
            onChange: (keys) => setSelected(keys as string[]),
            getCheckboxProps: () => ({ disabled: running }),
            preserveSelectedRowKeys: true,
          }}
        />
      </div>

      <PreviewModal
        url={previewUrl}
        loading={previewQuery.isFetching}
        data={previewQuery.data}
        error={previewQuery.isError ? apiErrorMessage(previewQuery.error) : undefined}
        onClose={() => setPreviewUrl(undefined)}
      />
    </PageLayout>
  );
}

function PreviewModal({
  url, loading, data, error, onClose,
}: {
  url?: string;
  loading: boolean;
  data?: CrawledProduct;
  error?: string;
  onClose: () => void;
}) {
  return (
    <Modal open={!!url} onCancel={onClose} footer={null} width={900} title="Xem trước dữ liệu từ trang hãng">
      {loading ? (
        <div className="py-16 text-center"><Spin /></div>
      ) : error ? (
        <div className="text-red-600 py-6">{error}</div>
      ) : data ? (
        <div className="flex flex-col gap-4">
          <div>
            <div className="text-lg font-semibold text-slate-800">{data.name}</div>
            <div className="text-sm text-slate-500 mt-1">
              SKU: <b className="text-slate-700">{data.model}</b>
              {data.existing_product && (
                <Tag color="green" className="ml-2">Đã có trong shop: {data.existing_product.name}</Tag>
              )}
            </div>
            {data.short_description && <div className="mt-2 text-slate-700">{data.short_description}</div>}
          </div>

          <div>
            <div className="font-medium mb-2">Ảnh ({data.image_urls.length})</div>
            <Image.PreviewGroup>
              <div className="flex flex-wrap gap-2">
                {data.image_urls.map((src) => (
                  <Image key={src} src={src} width={96} height={96} style={{ objectFit: 'contain' }}
                    className="border border-slate-200 rounded" />
                ))}
              </div>
            </Image.PreviewGroup>
          </div>

          <div>
            <div className="font-medium mb-2">Thông số kỹ thuật ({data.specs.length})</div>
            <div className="max-h-72 overflow-auto border border-slate-200 rounded">
              <table className="w-full text-sm">
                <tbody>
                  {data.specs.map((s) => (
                    <tr key={s.name} className="border-b border-slate-100 align-top">
                      <td className="p-2 text-slate-500 w-1/3">{s.name}</td>
                      <td className="p-2 text-slate-800 whitespace-pre-line">{s.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {data.description && (
            <div>
              <div className="font-medium mb-2">Mô tả</div>
              {/* HTML do server dựng từ text đã escape (chỉ h3/p) */}
              <div
                className="prose prose-sm max-w-none max-h-72 overflow-auto border border-slate-200 rounded p-3"
                dangerouslySetInnerHTML={{ __html: data.description }}
              />
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
