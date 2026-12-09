export interface DiscountInput {
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  minimumSubtotalVnd: number;
  usageLimit: number | null;
  startsAt: string;
  endsAt: string | null;
  active: boolean;
}

export interface DiscountView extends DiscountInput {
  id: string;
  uses: number;
}
