import { NextRequest, NextResponse } from 'next/server';
import DodoPayments from 'dodopayments';
import { issueLifetimeLicenseKey, signSingleUnlockToken, paymentsEnabled, paidPlan } from '@/lib/licensing';

export async function GET(req: NextRequest) {
  const checkout = req.nextUrl.searchParams.get('checkout');
  const sessionId = checkout && /^[a-f0-9-]{36}$/.test(checkout)
    ? req.cookies.get(`bwb-${checkout}`)?.value : undefined;
  if (!sessionId || !/^[a-zA-Z0-9_-]+$/.test(sessionId)) {
    return NextResponse.json({ error: 'Reopen the checkout return link in the original browser.' }, { status: 400 });
  }
  const apiKey = process.env.DODO_PAYMENTS_API_KEY;
  const environment = process.env.DODO_PAYMENTS_ENVIRONMENT;
  if (!apiKey || !paymentsEnabled() || (environment !== 'test_mode' && environment !== 'live_mode')) {
    return NextResponse.json({ error: 'Payment verification unavailable.' }, { status: 503 });
  }
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const dodo = new DodoPayments({ bearerToken: apiKey, environment });
    const session = await dodo.checkoutSessions.retrieve(sessionId);
    if (session.payment_status !== 'succeeded' || !session.payment_id) {
      return NextResponse.json({ error: 'Payment not confirmed. Refresh to check again before paying again.' }, { status: 402 });
    }
    const payment = await dodo.payments.retrieve(session.payment_id);
    const plan = paidPlan(payment, process.env.DODO_PRODUCT_SINGLE_ID, process.env.DODO_PRODUCT_LIFETIME_ID);
    if (!plan || payment.payment_id !== session.payment_id || (payment.checkout_session_id && payment.checkout_session_id !== sessionId)) {
      return NextResponse.json({ error: 'Could not verify this purchase.' }, { status: 403 });
    }
    if (plan === 'lifetime') {
      return NextResponse.json({ ok: true, plan, licenseKey: issueLifetimeLicenseKey(payment.payment_id) }, { headers });
    }
    const fingerprint = String(payment.metadata.fingerprint);
    const purchased = Date.parse(payment.created_at);
    if (!Number.isFinite(purchased) || purchased + 7 * 86400000 <= Date.now()) {
      return NextResponse.json({ error: 'Single repair access expired.' }, { status: 410 });
    }
    const token = signSingleUnlockToken(fingerprint, payment.payment_id, purchased);
    return NextResponse.json({ ok: true, plan, fingerprint, token }, { headers });
  } catch {
    return NextResponse.json({ error: 'Could not reach Dodo. Refresh to retry verification.' }, { status: 502 });
  }
}
