export const shippingScopes = ['ho_chi_minh_city', 'nationwide'] as const;
export type ShippingScope = (typeof shippingScopes)[number];
export const orderStates = [
  'awaiting_payment',
  'awaiting_confirmation',
  'paid',
  'preparing',
  'shipping',
  'delivered',
  'cancelled',
  'payment_rejected',
] as const;
export type OrderState = (typeof orderStates)[number];

export interface PurchaseItem {
  slug: string;
  quantity: number;
}

export interface CartLine extends PurchaseItem {
  name: string;
  unitPriceVnd: number;
  weightGrams: number;
  available: number;
}

export interface ShippingOption {
  scope: ShippingScope;
  name: string;
  feeVnd: number;
}

export interface ShippingSetting extends ShippingOption {
  active: boolean;
}

export interface CartView {
  items: CartLine[];
  subtotalVnd: number | null;
  checkoutReady: boolean;
  shipping: ShippingOption[];
}

export interface OrderTotals {
  subtotalVnd: number;
  shippingFeeVnd: number;
  discountVnd: number;
  totalVnd: number;
  discountCode?: string;
}

export interface CheckoutQuote extends OrderTotals {
  items: CartLine[];
  shipping: ShippingOption;
  quoteId: string;
}

export interface DeliveryAddress {
  recipientName: string;
  phone: string;
  email: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  note: string;
}

export interface PlaceOrder extends DeliveryAddress {
  item?: PurchaseItem;
  quoteId: string;
  checkoutKey: string;
  discountCode?: string;
}

export interface OrderSummary {
  code: string;
  status: OrderState;
  totalVnd: number;
  createdAt: string;
}

export interface BankTransfer {
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export type PaymentDecision = 'confirm' | 'reject';

export interface PaymentReview extends OrderSummary {
  reportedAt: string;
}

export interface OrderView extends OrderSummary, OrderTotals {
  bankTransfer: BankTransfer | null;
  autoPayment: boolean;
  recipient: Omit<DeliveryAddress, 'email' | 'note'> & {
    email: string | null;
    note: string | null;
  };
  shippingMethodName: string;
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPriceVnd: number;
    weightGrams: number;
  }[];
  history: { id: string; status: OrderState; createdAt: string }[];
}
