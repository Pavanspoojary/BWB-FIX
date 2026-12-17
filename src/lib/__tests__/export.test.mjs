import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { build } from 'esbuild';
import { issueLifetimeLicenseKey, signSingleUnlockToken } from '../licensing.ts';

// Exercise the real route and signing functions. Only the remote provider is replaced.
const bundle = await build({
  entryPoints: ['src/app/api/export/route.ts'],
  platform: 'node', format: 'esm', write: false, bundle: true,
  define: { __BWB_EXPORT_WORKER__: JSON.stringify('/* private worker */') },
  plugins: [{
    name: 'payment-fixtures',
    setup(builder) {
      builder.onResolve({ filter: /^dodopayments$/ }, () => ({ path: 'dodo', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
        contents: 'export default class { payments = { retrieve: id => globalThis.lookup(id) } }',
      }));
    },
  }],
});
const { POST } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const fingerprint = 'b'.repeat(64);
const request = data => POST(new Request('https://example.test/api/export', {
  method: 'POST', body: JSON.stringify({ fingerprint, ...data }),
}));

test('export requires a signed receipt and a current provider confirmation', async t => {
  const env = { ...process.env };
  t.after(() => { process.env = env; delete globalThis.lookup; });
  Object.assign(process.env, {
    NODE_ENV: 'production', DODO_PAYMENTS_ENVIRONMENT: 'live_mode',
    DODO_PRODUCT_SINGLE_ID: 'one', DODO_PRODUCT_LIFETIME_ID: 'life',
    DODO_PAYMENTS_API_KEY: 'fixture', BWB_SIGNING_SECRET: randomBytes(32).toString('hex'),
  });
  const token = signSingleUnlockToken(fingerprint, 'pay_123');
  const licenseKey = issueLifetimeLicenseKey('pay_123');
  let calls = 0;
  const purchase = {
    payment_id: 'pay_123', status: 'succeeded', total_amount: 299, created_at: new Date().toISOString(),
    product_cart: [{ product_id: 'one', quantity: 1 }], metadata: { plan: 'single', fingerprint },
  };
  globalThis.lookup = () => { calls++; return purchase; };
  for (const invalid of [{}, { token: 'fake' }, { licenseKey: 'invalid' }, { token, fingerprint: 'c'.repeat(64) }]) {
    assert.equal((await request(invalid)).status, 403);
  }
  assert.equal(calls, 0);
  const response = await request({ token });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.match(await response.text(), /private worker/);
  assert.equal((await request({ licenseKey })).status, 403);
  for (const changes of [
    { refund_status: 'full' }, { status: 'failed' }, { payment_id: 'pay_other' },
    { metadata: { plan: 'single', fingerprint: 'd'.repeat(64) } }, { created_at: '2020-01-01' },
  ]) {
    globalThis.lookup = () => ({ ...purchase, ...changes });
    assert.equal((await request({ token })).status, 403);
  }
  globalThis.lookup = () => ({
    ...purchase, total_amount: 3900, metadata: { plan: 'lifetime' }, product_cart: [{ product_id: 'life', quantity: 1 }],
  });
  assert.equal((await request({ licenseKey })).status, 200);
  globalThis.lookup = () => { throw new Error('unavailable'); };
  assert.equal((await request({ licenseKey })).status, 503);
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
  assert.equal((await request({ licenseKey })).status, 403);
});
