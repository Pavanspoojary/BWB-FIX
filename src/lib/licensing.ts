import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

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

export function paidPlan(payment: {
  status?: string | null;
  refund_status?: string | null;
  metadata: Record<string, unknown>;
  product_cart?: { product_id: string; quantity: number }[] | null;
}, single?: string, lifetime?: string): PlanTier | null {
  if (!single || !lifetime || single === lifetime || payment.status !== 'succeeded' || payment.refund_status) return null;
  const cart = payment.product_cart;
  if (cart?.length !== 1 || cart[0].quantity !== 1) return null;
  const { plan, fingerprint } = payment.metadata;
  if (plan === 'lifetime' && cart[0].product_id === lifetime) return plan;
  if (plan === 'single' && cart[0].product_id === single &&
      typeof fingerprint === 'string' && /^[a-f0-9]{64}$/.test(fingerprint)) return plan;
  return null;
}

function getSigningSecret(): string {
  if (process.env.NODE_ENV === 'production' && !signingConfigured()) throw new Error('Signing unavailable');
  if (process.env.DODO_PAYMENTS_ENVIRONMENT === 'test_mode' || !process.env.DODO_PAYMENTS_API_KEY) {
    return 'test:' + (process.env.BWB_SIGNING_SECRET || 'local');
  }
  if (!signingConfigured()) throw new Error('Signing unavailable');
  return process.env.BWB_SIGNING_SECRET!;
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
export function signSingleUnlockToken(fingerprint: string, ttlDays = 7, issuedAt = Date.now()): string {
  const exp = issuedAt + ttlDays * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ type: 'single', fp: fingerprint, exp })).toString('base64url');
  const sig = hmacHex(payload).slice(0, 32);
  return `${payload}.${sig}`;
}

export function verifySingleUnlockToken(token: string, expectedFingerprint: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = hmacHex(payload).slice(0, 32);
  if (!constantTimeMatch(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return (
      parsed?.type === 'single' &&
      parsed?.fp === expectedFingerprint &&
      typeof parsed?.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

/**
 * Issues a signed Lifetime Unlimited license key: BWB-LIFE-<8HEX>-<12HEX>.
 */
export function issueLifetimeLicenseKey(seed?: string): string {
  const id = (seed
    ? hmacHex(`seed:${seed}`).slice(0, 8)
    : randomBytes(4).toString('hex')
  ).toUpperCase();
  const sig = hmacHex(`lifetime:${id}`).slice(0, 12).toUpperCase();
  return `BWB-LIFE-${id}-${sig}`;
}

export function verifyLifetimeLicenseKey(rawKey: string): boolean {
  const normalized = rawKey.trim().toUpperCase();
  const match = /^BWB-LIFE-([0-9A-F]{8})-([0-9A-F]{12})$/.exec(normalized);
  if (!match) return false;
  const [, id, sig] = match;
  const expectedSig = hmacHex(`lifetime:${id}`).slice(0, 12).toUpperCase();
  return constantTimeMatch(sig, expectedSig);
}
