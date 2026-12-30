const currency = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export const formatVnd = (value: number | bigint): string => currency.format(value);

export function formatLineTotal({
  unitPriceVnd,
  quantity,
}: {
  unitPriceVnd: number;
  quantity: number;
}): string {
  return formatVnd(BigInt(unitPriceVnd) * BigInt(quantity));
}
