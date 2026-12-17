import test from 'node:test';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import {
  signSingleUnlockToken,
  paidPlan, paymentsEnabled, lifetimePaymentId, singlePaymentId,
  verifySingleUnlockToken,
  issueLifetimeLicenseKey,
  verifyLifetimeLicenseKey,
} from '../licensing.ts';

process.env.BWB_SIGNING_SECRET = randomBytes(32).toString('hex');
process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';

test('single unlock token verifies for matching fingerprint and rejects mismatch', () => {
  const fp = 'a'.repeat(64);
  const token = signSingleUnlockToken(fp, 'pay_AbC');
  assert.equal(verifySingleUnlockToken(token, fp), true);
  assert.equal(verifySingleUnlockToken(token, 'b'.repeat(64)), false);
  assert.equal(verifySingleUnlockToken(`${token}tamper`, fp), false);
});

test('expired single unlock token is rejected', () => {
  const fp = 'c'.repeat(64);
  const token = signSingleUnlockToken(fp, 'pay_AbC', Date.now() - 8 * 86400000);
  assert.equal(verifySingleUnlockToken(token, fp), false);
});

test('lifetime license key issues valid format and rejects tampering', () => {
  const key = issueLifetimeLicenseKey('pay_AbC');
  assert.match(key, /^BWB-LIFE-[0-9A-F]{14}-[0-9A-F]{32}$/);
  assert.equal(verifyLifetimeLicenseKey(key), true);
  assert.equal(verifyLifetimeLicenseKey(key.toLowerCase()), true);
  assert.equal(verifyLifetimeLicenseKey('BWB-LIFE-00000000-000000000000'), false);
  assert.equal(verifyLifetimeLicenseKey(key.slice(0, -1) + (key.endsWith('A') ? 'B' : 'A')), false);
});

test('Dodo unlock requires the matching paid product, quantity and file', () => {
  const payment = {
    status: 'succeeded', total_amount: 299,
    metadata: { plan: 'single', fingerprint: 'a'.repeat(64) },
    product_cart: [{ product_id: 'one', quantity: 1 }],
  };
  const plan = overrides => paidPlan({ ...payment, ...overrides }, 'one', 'life');
  assert.equal(plan({}), 'single');
  assert.equal(plan({ metadata: { plan: 'lifetime' }, product_cart: [{ product_id: 'life', quantity: 1 }] }), 'lifetime');
  for (const invalid of [
    { total_amount: 0 }, { disputes: [{}] }, { status: 'processing' }, { status: 'failed' }, { refund_status: 'full' },
    { metadata: { plan: 'lifetime' } }, { metadata: { plan: 'single' } },
    { product_cart: [] }, { product_cart: [{ product_id: 'one', quantity: 2 }] },
  ]) assert.equal(plan(invalid), null);
});

test('reopening checkout cannot restart the seven day window', () => {
  const fp = 'a'.repeat(64);
  const paidAt = Date.now() - 6 * 86400000;
  const token = signSingleUnlockToken(fp, 'pay_AbC', paidAt);
  const receipt = JSON.parse(Buffer.from(token.split('.')[0], 'base64url'));
  assert.equal(receipt.exp, paidAt + 7 * 86400000);
  assert.equal(signSingleUnlockToken(fp, 'pay_AbC', paidAt), token);
});

test('sandbox credentials cannot authorize production or cross into live mode', t => {
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  process.env.NODE_ENV = 'production';
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
  process.env.DODO_PAYMENTS_API_KEY = 'test';
  process.env.DODO_PRODUCT_SINGLE_ID = 'one';
  process.env.DODO_PRODUCT_LIFETIME_ID = 'life';
  process.env.BWB_SIGNING_SECRET = 'a'.repeat(64);
  assert.equal(paymentsEnabled(), false);
  const fp = 'b'.repeat(64);
  const token = signSingleUnlockToken(fp, 'pay_AbC');
  const key = issueLifetimeLicenseKey('pay_AbC');
  assert.equal(singlePaymentId(token, fp), 'pay_AbC');
  assert.equal(lifetimePaymentId(key), 'pay_AbC');
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'live_mode';
  assert.equal(paymentsEnabled(), true);
  assert.equal(singlePaymentId(token, fp), null);
  assert.equal(lifetimePaymentId(key), null);
  delete process.env.BWB_SIGNING_SECRET;
  assert.equal(paymentsEnabled(), false);
});

test('identical first 16 MiB and file size cannot mask different footage', async () => {
  const { computeFileFingerprint } = await import('../fingerprint.ts');
  const common = new Uint8Array(16 << 20);
  const file = tail => new File([common, tail], 'clip.mp4');
  const a = await computeFileFingerprint(file('a'));
  assert.notEqual(a, await computeFileFingerprint(file('b')));
  assert.equal(a, await computeFileFingerprint(file('a')));
});
