import { api } from '../client';
import { buildQuery } from '../utils';

export type EscrowStatus =
  | 'none'
  | 'held'
  | 'frozen'
  | 'released'
  | 'refunded'
  | 'partially_refunded';

export type PayoutStatus = 'on_hold' | 'pending' | 'processing' | 'paid' | 'failed';

export type PayoutMethod =
  | 'stripe_connect'
  | 'paypal'
  | 'razorpay'
  | 'remitly'
  | 'wipay'
  | 'bank_transfer';

export const PAYOUT_METHOD_LABELS: Record<PayoutMethod, string> = {
  stripe_connect: 'Stripe (bank deposit)',
  paypal: 'PayPal',
  razorpay: 'Razorpay (UPI / bank)',
  remitly: 'Remitly',
  wipay: 'WiPay',
  bank_transfer: 'Bank transfer',
};

/** What to ask the traveler for, per manual method. */
export const PAYOUT_HANDLE_HINTS: Record<PayoutMethod, { label: string; placeholder: string }> = {
  stripe_connect: { label: '', placeholder: '' },
  paypal: { label: 'PayPal email', placeholder: 'you@example.com' },
  razorpay: { label: 'UPI ID or bank account (IFSC)', placeholder: 'name@okaxis' },
  remitly: { label: 'Recipient phone or bank details for Remitly', placeholder: '+91 98xxxxxxx' },
  wipay: { label: 'WiPay account email or phone', placeholder: 'you@example.com' },
  bank_transfer: { label: 'Bank account details', placeholder: 'Account no., bank, branch code' },
};

export const PAYOUT_COUNTRIES = [
  { value: 'CA', label: 'Canada' },
  { value: 'IN', label: 'India' },
  { value: 'US', label: 'United States' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'PK', label: 'Pakistan' },
  { value: 'TT', label: 'Trinidad and Tobago' },
  { value: 'JM', label: 'Jamaica' },
  { value: 'BB', label: 'Barbados' },
  { value: 'GY', label: 'Guyana' },
];

export interface PayoutSettings {
  country: string | null;
  mode: 'stripe_connect' | 'manual' | null;
  method: PayoutMethod | null;
  handle: string | null;
  availableMethods: PayoutMethod[];
  stripe: {
    configured: boolean;
    accountConnected: boolean;
    payoutsEnabled: boolean;
    requirementsDue: boolean;
  };
  ready: boolean;
}

export interface PayoutRow {
  id: string;
  bookingId: string;
  bookingRef: string | null;
  amount: number;
  currency: string;
  status: PayoutStatus;
  method: PayoutMethod | null;
  reference: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string | null;
  traveler?: {
    id: string;
    fullName: string | null;
    email: string | null;
    country: string | null;
    payoutMethod: PayoutMethod | null;
    payoutHandle: string | null;
  };
}

export interface EscrowView {
  bookingId: string;
  escrowStatus: EscrowStatus;
  currency: string;
  amountHeld: number | null;
  autoReleaseAt: string | null;
  releasedAt: string | null;
  refundAmount: number | null;
  payout: {
    status: PayoutStatus;
    amount: number;
    currency: string;
    method: PayoutMethod | null;
    paidAt: string | null;
  } | null;
  ledger: { type: string; amount: number; currency: string; note: string | null; at: string | null }[];
}

export interface EscrowSummary {
  ledger: { type: string; currency: string; amount: number }[];
  currentlyHeld: { currency: string; escrowStatus: string; amount: number; bookings: number }[];
  payouts: { status: PayoutStatus; currency: string; amount: number; count: number }[];
}

export const escrowService = {
  getBookingEscrow: (bookingId: string) => api.get<EscrowView>(`/bookings/${bookingId}/escrow`),

  getPayoutSettings: () => api.get<PayoutSettings>('/payouts/settings'),
  updatePayoutSettings: (data: { country: string; method?: PayoutMethod; handle?: string }) =>
    api.patch<PayoutSettings>('/payouts/settings', data),
  startStripeOnboarding: () => api.post<{ url: string }>('/payouts/stripe/onboard', {}),
  openStripeDashboard: () => api.post<{ url: string }>('/payouts/stripe/dashboard', {}),
  getMyPayouts: () => api.get<PayoutRow[]>('/payouts/my'),

  // Admin
  getSummary: () => api.get<EscrowSummary>('/admin/escrow/summary'),
  listPayouts: (params: { status?: string; page?: number; limit?: number }) =>
    api.get<{ data: PayoutRow[]; total: number; page: number; limit: number }>(
      `/admin/payouts${buildQuery(params)}`,
    ),
  markPayoutPaid: (payoutId: string, data: { reference: string; method?: PayoutMethod }) =>
    api.post<PayoutRow>(`/admin/payouts/${payoutId}/mark-paid`, data),
  retryPayout: (payoutId: string) => api.post<PayoutRow>(`/admin/payouts/${payoutId}/retry`, {}),
};

export function formatMoney(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export const ESCROW_STATUS_COPY: Record<EscrowStatus, { label: string; color: string; help: string }> = {
  none: { label: 'Not paid', color: 'gray', help: 'Payment has not been made yet.' },
  held: {
    label: 'Held in escrow',
    color: 'blue',
    help: 'Tohdah is holding the payment. It is released to the traveler once delivery is confirmed.',
  },
  frozen: {
    label: 'Frozen (dispute)',
    color: 'orange',
    help: 'A dispute is open. Funds stay locked until our support team resolves it.',
  },
  released: { label: 'Released', color: 'green', help: 'Payment was released to the traveler.' },
  refunded: { label: 'Refunded', color: 'grape', help: 'Payment was refunded to the sender.' },
  partially_refunded: {
    label: 'Partially refunded',
    color: 'grape',
    help: 'Part of the payment was refunded to the sender; the rest went to the traveler.',
  },
};

export const PAYOUT_STATUS_COLORS: Record<PayoutStatus, string> = {
  on_hold: 'yellow',
  pending: 'blue',
  processing: 'cyan',
  paid: 'green',
  failed: 'red',
};
