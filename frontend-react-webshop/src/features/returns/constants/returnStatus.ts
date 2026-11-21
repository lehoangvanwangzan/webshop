import type { ReturnStatus } from '../types/returns.types';

/** Màu antd Tag theo trạng thái yêu cầu đổi trả */
export const RETURN_STATUS_COLOR: Record<ReturnStatus, string> = {
  pending: 'gold',
  approved: 'blue',
  rejected: 'red',
  received: 'cyan',
  refunded: 'green',
};
