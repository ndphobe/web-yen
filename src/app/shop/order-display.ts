import type { OrderState } from '../../../shared/shop.mts';

export const orderLabel: Record<OrderState, string> = {
  awaiting_payment: 'Chờ thanh toán',
  awaiting_confirmation: 'Chờ xác nhận',
  paid: 'Đã thanh toán',
  preparing: 'Đang chuẩn bị hàng',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
  payment_rejected: 'Thanh toán bị từ chối',
};

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'medium',
  timeStyle: 'short',
});
export const formatOrderDate = (timestamp: string) => dateTime.format(new Date(timestamp));
