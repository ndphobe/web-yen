import type { DeliveryAddress } from './shop.mts';

function requiredText(label: string, min: number, max: number) {
  return (value: string) => {
    if (!value) return `Nhập ${label}.`;
    if (value.length < min) return `Nhập ít nhất ${min} ký tự cho ${label}.`;
    if (value.length > max)
      return `${label.charAt(0).toUpperCase() + label.slice(1)} tối đa ${max} ký tự.`;
    return undefined;
  };
}

function phone(value: string) {
  if (!value) return 'Nhập số điện thoại người nhận.';
  if (!/^(?:0|\+84)/.test(value)) return 'Số điện thoại phải bắt đầu bằng 0 hoặc +84.';
  if (!/^\+?\d+$/.test(value))
    return 'Nhập các chữ số liền nhau, không có khoảng trắng hay dấu gạch.';
  if (value.startsWith('0')) {
    return value.length === 10 ? undefined : 'Số điện thoại bắt đầu bằng 0 phải có đúng 10 chữ số.';
  }
  if (value[3] === '0') return 'Khi dùng +84, bỏ số 0 ở đầu số điện thoại.';
  return value.length === 12 ? undefined : 'Sau +84 phải có đúng 9 chữ số.';
}

const emailFormat =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;
export const deliveryFields = {
  recipientName: requiredText('họ tên người nhận', 2, 100),
  phone,
  email: (value: string) => {
    if (value.length > 254) return 'Email tối đa 254 ký tự.';
    return !value || emailFormat.test(value)
      ? undefined
      : 'Email chưa đúng định dạng. Ví dụ ten@example.com.';
  },
  province: requiredText('tỉnh/thành', 1, 100),
  district: requiredText('quận/huyện', 1, 100),
  ward: requiredText('phường/xã', 1, 100),
  streetAddress: requiredText('địa chỉ cụ thể', 3, 200),
  note: (value: string) => (value.length <= 500 ? undefined : 'Ghi chú tối đa 500 ký tự.'),
} satisfies Record<keyof DeliveryAddress, (value: string) => string | undefined>;
