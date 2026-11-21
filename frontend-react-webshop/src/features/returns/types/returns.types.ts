export type ReturnStatus = 'pending' | 'approved' | 'rejected' | 'received' | 'refunded';
export type ItemCondition = 'new' | 'used' | 'damaged';
export type RefundMethod = 'original_payment' | 'store_credit' | 'bank_transfer';

export interface ReturnReason {
  id: number;
  reason_name: string;
}

export interface ReturnRequest {
  id: number;
  order_id: number;
  order_number: string | null;
  status: ReturnStatus;
  status_label: string;
  reason: string | null;
  notes: string | null;
  requested_date: string;
  approved_date: string | null;
  received_date: string | null;
  refunded_date: string | null;
  total_refundable: number;
  items: {
    id: number;
    order_item_id: number;
    product_id: number;
    product_name: string;
    quantity: number;
    condition: ItemCondition;
    refund_amount: number;
  }[];
  refund: { amount: number; method: RefundMethod; method_label: string; transaction_id: string | null; date: string } | null;
  /** Chỉ có ở API admin */
  customer?: { full_name: string; email: string; phone: string | null } | null;
}

export interface MyReturnsResponse {
  eligibility: { can_request: boolean; deadline: string | null; reason: string | null } | null;
  items: ReturnRequest[];
}

export interface CreateReturnPayload {
  order_id: number;
  return_reason_id: number;
  notes?: string;
  items: { order_item_id: number; quantity: number; condition?: ItemCondition }[];
}

export interface RefundPayload {
  refund_amount: number;
  refund_method: RefundMethod;
  transaction_id?: string;
  notes?: string;
}
