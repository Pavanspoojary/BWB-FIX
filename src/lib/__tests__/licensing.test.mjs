import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signSingleUnlockToken,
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
