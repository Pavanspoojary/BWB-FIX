import { createHmac, timingSafeEqual } from 'node:crypto';

export const PRICING = {
  single: {
    id: 'single',
    name: 'Single Repair',
    amountCents: 299,
    displayPrice: '$2.99',
    unit: '/ video',
  },
  lifetime: {
    id: 'lifetime',
    name: 'Lifetime Unlimited',
    amountCents: 3900,
    compareAtPrice: '$99',
    displayPrice: '$39',
    unit: '/ one-time',
  },
} as const;

export type PlanTier = keyof typeof PRICING;

export function signingConfigured(): boolean {
  const secret = process.env.BWB_SIGNING_SECRET;
  return !!secret && secret.length >= 32 && secret !== 'change-this-to-a-long-random-secret-in-production'
    && secret !== 'bwb-dev-local-signing-secret-do-not-use-in-prod';
}

export function paymentsEnabled() {
  const mode = process.env.DODO_PAYMENTS_ENVIRONMENT;
  const single = process.env.DODO_PRODUCT_SINGLE_ID;
  const lifetime = process.env.DODO_PRODUCT_LIFETIME_ID;
  return !!single && !!lifetime && single !== lifetime &&
    signingConfigured() && !!process.env.DODO_PAYMENTS_API_KEY &&
    (mode === 'live_mode' || (mode === 'test_mode' && process.env.NODE_ENV === 'development' && !process.env.VERCEL));
}

export function paidPlan(payment: {
  status?: string | null;
  total_amount: number;
  disputes?: unknown[];
  refund_status?: string | null;
  metadata: Record<string, unknown>;
  product_cart?: { product_id: string; quantity: number }[] | null;
}, single?: string, lifetime?: string): PlanTier | null {
  if (!single || !lifetime || single === lifetime || payment.status !== 'succeeded' || payment.refund_status) return null;
  if (!(payment.total_amount > 0) || payment.disputes?.length) return null;
  const cart = payment.product_cart;
  if (cart?.length !== 1 || cart[0].quantity !== 1) return null;
  const { plan, fingerprint } = payment.metadata;
  if (plan === 'lifetime' && cart[0].product_id === lifetime) return plan;
  if (plan === 'single' && cart[0].product_id === single &&
      typeof fingerprint === 'string' && /^[a-f0-9]{64}$/.test(fingerprint)) return plan;
  return null;
}

function getSigningSecret(): string {
  if (!signingConfigured()) throw new Error('Signing unavailable');
  return process.env.DODO_PAYMENTS_ENVIRONMENT + ':' + process.env.BWB_SIGNING_SECRET;
}

function hmacHex(payload: string): string {
  return createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Issues a signed 7-day unlock token bound to a specific video file fingerprint.
 */
export function signSingleUnlockToken(fingerprint: string, paymentId: string, issuedAt = Date.now()): string {
  const exp = issuedAt + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ type: 'single', fp: fingerprint, exp, paymentId })).toString('base64url');
  const sig = hmacHex(payload).slice(0, 32);
  return `${payload}.${sig}`;
}

export function singlePaymentId(token: string, fingerprint: string): string | null {
  if (!/^[a-f0-9]{64}$/.test(fingerprint) || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!constantTimeMatch(sig, hmacHex(payload).slice(0, 32))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data?.type === 'single' && data.fp === fingerprint && data.exp > Date.now()
      && /^pay_[a-zA-Z0-9_-]+$/.test(data.paymentId) ? data.paymentId : null;
  } catch {
    return null;
  }
}

export function verifySingleUnlockToken(token: string, fingerprint: string): boolean {
  return singlePaymentId(token, fingerprint) !== null;
}

// Encode case-sensitive provider IDs as hex so pasted keys are case insensitive.
export function issueLifetimeLicenseKey(paymentId: string): string {
  const id = Buffer.from(paymentId).toString('hex').toUpperCase();
  const signature = hmacHex('lifetime:' + id).slice(0, 32).toUpperCase();
  return `BWB-LIFE-${id}-${signature}`;
}

export function lifetimePaymentId(key: string): string | null {
  const match = /^BWB-LIFE-([0-9A-F]{10,160})-([0-9A-F]{32})$/.exec(key.trim().toUpperCase());
  if (!match) return null;
  const id = Buffer.from(match[1], 'hex').toString();
  if (!/^pay_[a-zA-Z0-9_-]+$/.test(id)) return null;
  return constantTimeMatch(match[0], issueLifetimeLicenseKey(id)) ? id : null;
}

export function verifyLifetimeLicenseKey(key: string): boolean {
  return lifetimePaymentId(key) !== null;
}
