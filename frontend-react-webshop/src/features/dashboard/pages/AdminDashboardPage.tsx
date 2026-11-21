import {
  TrendingUp, TrendingDown, ShoppingCart, Users,
  LayoutDashboard, Package, Clock, AlertCircle, CheckCircle,
  ArrowRight,
} from 'lucide-react';
import { Link } from 'react-router';
import { ROUTES } from '@routes/routes';
import { PageLayout } from '@shared/components/PageLayout';
import { useDashboardStats } from '../hooks/useDashboardStats';
import { ORDER_STATUS_LABEL, formatPrice } from '@features/orders/constants/orderStatus';
import type { OrderStatus } from '@features/orders/types/orders.types';

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending:    'bg-amber-100 text-amber-700',
  confirmed:  'bg-blue-100 text-blue-700',
  processing: 'bg-indigo-100 text-indigo-700',
  shipped:    'bg-cyan-100 text-cyan-700',
  delivered:  'bg-emerald-100 text-emerald-700',
  cancelled:  'bg-rose-100 text-rose-700',
  refunded:   'bg-purple-100 text-purple-700',
};

const STATUS_ICON: Partial<Record<OrderStatus, React.ReactNode>> = {
  delivered: <CheckCircle className="w-3 h-3" />,
  cancelled: <AlertCircle className="w-3 h-3" />,
  refunded:  <AlertCircle className="w-3 h-3" />,
};

const ACTIVITY_DOT: Record<string, string> = {
  order: 'bg-blue-500', alert: 'bg-rose-500', user: 'bg-purple-500',
};

/** "5 phút trước", "3 giờ trước", "2 ngày trước" */
function timeAgo(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

const formatChange = (pct: number | null | undefined) =>
  pct === null || pct === undefined ? null : `${pct > 0 ? '+' : ''}${pct}%`;

const DashboardAction = () => (
  <div className="hidden sm:flex flex-col items-end gap-0.5">
    <p className="text-sm font-semibold text-slate-700">
      {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
    </p>
    <p className="text-xs text-slate-400">
      Cập nhật: {new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
    </p>
  </div>
);

export function AdminDashboardPage() {
  const { data: stats, isLoading: statsLoading } = useDashboardStats();

  const loadingText = statsLoading ? '…' : '—';
  const STATS = [
    {
      id: 'revenue', label: 'Doanh Thu (đơn đã giao)',
      value: stats ? formatPrice(stats.revenue.value) : loadingText,
      change: formatChange(stats?.revenue.change_pct), up: stats?.revenue.up ?? true,
      icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50',
      note: undefined as string | undefined,
    },
    {
      id: 'orders', label: 'Đơn Hàng Mới',
      value: stats ? stats.new_orders.value.toLocaleString('vi-VN') : loadingText,
      change: formatChange(stats?.new_orders.change_pct), up: stats?.new_orders.up ?? true,
      icon: ShoppingCart, color: 'text-blue-600', bg: 'bg-blue-50',
      note: stats && stats.pending_orders > 0 ? `${stats.pending_orders} đơn chờ xác nhận` : undefined,
    },
    {
      id: 'users', label: 'Người Dùng',
      value: stats ? stats.total_users.toLocaleString('vi-VN') : loadingText,
      change: formatChange(stats?.user_change_pct), up: stats?.user_change_up ?? true,
      icon: Users, color: 'text-purple-600', bg: 'bg-purple-50',
      note: undefined,
    },
    {
      id: 'products', label: 'Sản Phẩm Đang Bán',
      value: stats ? stats.total_active_products.toLocaleString('vi-VN') : loadingText,
      change: formatChange(stats?.product_change_pct), up: stats?.product_change_up ?? true,
      icon: Package, color: 'text-orange-600', bg: 'bg-orange-50',
      note: undefined,
    },
  ];
  const recentOrders = stats?.recent_orders ?? [];
  const activity = stats?.activity ?? [];

  return (
    <PageLayout
      title="Bảng điều khiển"
      subtitle="Tổng quan hoạt động kinh doanh"
      action={<DashboardAction />}
    >
      {/* ── Stats ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {STATS.map((s) => (
          <div key={s.id} className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start">
              <div className={`${s.bg} p-2.5 rounded-xl`}>
                <s.icon className={`w-5 h-5 ${s.color}`} />
              </div>
              {s.change !== null && (
                <span className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full
                  ${s.up ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                  {s.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {s.change}
                </span>
              )}
            </div>
            <div className="mt-4">
              <p className="text-slate-500 text-xs font-medium">{s.label}</p>
              <p className="text-xl font-bold text-slate-800 mt-1">{s.value}</p>
              <p className="text-[11px] text-slate-400 mt-1">
                {s.note
                  ? <span className="text-amber-600 font-semibold">{s.note}</span>
                  : `${stats?.period_days ?? 30} ngày qua so với kỳ trước`}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Orders + Activity ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Recent orders */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
            <h2 className="text-base font-bold text-slate-800">Đơn hàng gần đây</h2>
            <Link
              to={ROUTES.ADMIN_ORDERS}
              className="flex items-center gap-1 text-blue-600 text-xs font-semibold hover:underline"
            >
              Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase font-semibold tracking-wide">
                  <th className="px-6 py-3">Mã đơn</th>
                  <th className="px-6 py-3">Khách hàng</th>
                  <th className="px-6 py-3 hidden md:table-cell">Ngày đặt</th>
                  <th className="px-6 py-3">Số tiền</th>
                  <th className="px-6 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {recentOrders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-xs text-slate-400">
                      {statsLoading ? 'Đang tải…' : 'Chưa có đơn hàng nào'}
                    </td>
                  </tr>
                )}
                {recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-3.5 font-mono font-medium text-slate-700 text-xs">{o.order_number}</td>
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-slate-800 text-xs">{o.customer_name}</div>
                      <div className="text-slate-400 text-[11px] line-clamp-1">
                        {o.first_item ?? '—'}{o.item_count > 1 ? ` và ${o.item_count - 1} sản phẩm khác` : ''}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-slate-500 text-xs hidden md:table-cell">
                      {new Date(o.created_at).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-slate-800 text-xs whitespace-nowrap">{formatPrice(o.total_amount)}</td>
                    <td className="px-6 py-3.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLE[o.status]}`}>
                        {STATUS_ICON[o.status] ?? <Clock className="w-3 h-3" />}
                        {ORDER_STATUS_LABEL[o.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Activity feed */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h2 className="text-base font-bold text-slate-800 mb-5">Hoạt động gần đây</h2>
          <div className="space-y-4">
            {activity.length === 0 && (
              <p className="text-xs text-slate-400">{statsLoading ? 'Đang tải…' : 'Chưa có hoạt động nào'}</p>
            )}
            {activity.map((a, i) => (
              <div key={i} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${ACTIVITY_DOT[a.type] ?? 'bg-slate-400'}`} />
                  {i < activity.length - 1 && <div className="w-px flex-1 bg-slate-100 my-1" />}
                </div>
                <div className="pb-1">
                  <p className="text-xs text-slate-700 font-medium leading-relaxed">{a.text}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{a.time ? timeAgo(a.time) : 'Cảnh báo tồn kho'}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Quick links ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { to: ROUTES.ADMIN_PRODUCTS, icon: Package, label: 'Quản lý sản phẩm', desc: 'Thêm, sửa, xoá sản phẩm', color: 'text-orange-500', bg: 'bg-orange-50' },
          { to: ROUTES.ADMIN_USERS,    icon: Users,   label: 'Quản lý người dùng', desc: 'Xem và phân quyền tài khoản', color: 'text-purple-500', bg: 'bg-purple-50' },
          { to: ROUTES.ADMIN_ORDERS,   icon: LayoutDashboard, label: 'Quản lý đơn hàng', desc: 'Xử lý và theo dõi đơn hàng', color: 'text-blue-500', bg: 'bg-blue-50' },
        ].map((q) => (
          <Link
            key={q.to}
            to={q.to}
            className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5 flex items-center gap-4 group"
          >
            <div className={`${q.bg} p-3 rounded-xl`}>
              <q.icon className={`w-5 h-5 ${q.color}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800">{q.label}</p>
              <p className="text-xs text-slate-500 mt-0.5">{q.desc}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 group-hover:translate-x-1 transition-all" />
          </Link>
        ))}
      </div>
    </PageLayout>
  );
}
