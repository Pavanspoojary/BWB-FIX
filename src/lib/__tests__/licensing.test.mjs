import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signSingleUnlockToken,
  paidPlan,
  verifySingleUnlockToken,
  issueLifetimeLicenseKey,
  verifyLifetimeLicenseKey,
} from '../licensing.ts';

test('single unlock token verifies for matching fingerprint and rejects mismatch', () => {
  const fp = 'a'.repeat(64);
  const token = signSingleUnlockToken(fp, 7);
  assert.equal(verifySingleUnlockToken(token, fp), true);
  assert.equal(verifySingleUnlockToken(token, 'b'.repeat(64)), false);
  assert.equal(verifySingleUnlockToken(`${token}tamper`, fp), false);
});

test('expired single unlock token is rejected', () => {
  const fp = 'c'.repeat(64);
  const token = signSingleUnlockToken(fp, -1);
  assert.equal(verifySingleUnlockToken(token, fp), false);
});

test('lifetime license key issues valid format and rejects tampering', () => {
  const key = issueLifetimeLicenseKey('sess_123');
  assert.match(key, /^BWB-LIFE-[0-9A-F]{8}-[0-9A-F]{12}$/);
  assert.equal(verifyLifetimeLicenseKey(key), true);
  assert.equal(verifyLifetimeLicenseKey(key.toLowerCase()), true);
  assert.equal(verifyLifetimeLicenseKey('BWB-LIFE-00000000-000000000000'), false);
});

test('Dodo unlock requires the matching paid product, quantity and file', () => {
  const payment = {
    status: 'succeeded',
    metadata: { plan: 'single', fingerprint: 'a'.repeat(64) },
    product_cart: [{ product_id: 'one', quantity: 1 }],
  };
  const plan = overrides => paidPlan({ ...payment, ...overrides }, 'one', 'life');
  assert.equal(plan({}), 'single');
  assert.equal(plan({ metadata: { plan: 'lifetime' }, product_cart: [{ product_id: 'life', quantity: 1 }] }), 'lifetime');
  for (const invalid of [
    { status: 'processing' }, { status: 'failed' }, { refund_status: 'full' },
    { metadata: { plan: 'lifetime' } }, { metadata: { plan: 'single' } },
    { product_cart: [] }, { product_cart: [{ product_id: 'one', quantity: 2 }] },
  ]) assert.equal(plan(invalid), null);
});

test('reopening checkout cannot restart the seven day window', () => {
  const fp = 'a'.repeat(64);
  assert.equal(verifySingleUnlockToken(signSingleUnlockToken(fp, 7, Date.now() - 8 * 86400000), fp), false);
});
