import { useState } from 'react';
import { App, Button, Input } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getApiErrorMessage } from '@features/cart/hooks/useCart';
import type { AdminOrder } from '@features/orders/types/orders.types';
import { warrantyApi } from '../api/warranty.api';

const splitSerials = (text: string) =>
  text
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Admin nhập serial thiết bị cho từng dòng hàng (mỗi dòng một serial, hoặc cách nhau bằng dấu phẩy) */
export function OrderSerialsEditor({ order }: { order: AdminOrder }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<number, string>>(() =>
    Object.fromEntries(order.items.map((i) => [i.id, (i.serials ?? []).map((s) => s.serial).join('\n')])),
  );

  const save = useMutation({
    mutationFn: () =>
      warrantyApi.setSerials(
        order.id,
        order.items.map((i) => ({ order_detail_id: i.id, serials: splitSerials(drafts[i.id] ?? '') })),
      ),
    onSuccess: () => {
      message.success('Đã lưu serial');
      qc.invalidateQueries({ queryKey: ['admin-order', order.id] });
    },
    onError: (err) => message.error(getApiErrorMessage(err)),
  });

  if (['cancelled', 'refunded'].includes(order.status)) return null;

  return (
    <div className="rounded-xl border border-slate-100 p-4">
      <p className="text-sm font-semibold text-slate-800 mb-1">Serial thiết bị (bảo hành)</p>
      <p className="text-xs text-slate-500 mb-3">
        Mỗi dòng một serial. Bảo hành tự tính từ ngày đơn giao thành công; khách tra cứu được tại trang Tra cứu bảo hành.
      </p>
      <div className="space-y-3">
        {order.items.map((item) => {
          const count = splitSerials(drafts[item.id] ?? '').length;
          return (
            <label key={item.id} className="block">
              <span className="flex justify-between text-xs text-slate-600 mb-1">
                <span className="line-clamp-1">{item.product_name}</span>
                <span className={count > item.quantity ? 'text-red-600 font-semibold' : 'text-slate-400'}>
                  {count}/{item.quantity}
                </span>
              </span>
              <Input.TextArea
                rows={Math.min(Math.max(item.quantity, 1), 4)}
                className="font-mono"
                value={drafts[item.id] ?? ''}
                onChange={(e) => setDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                placeholder={item.quantity > 1 ? 'SN001\nSN002' : 'SN001'}
              />
            </label>
          );
        })}
      </div>
      <Button className="mt-3" onClick={() => save.mutate()} loading={save.isPending}>
        Lưu serial
      </Button>
    </div>
  );
}
