import { NextRequest, NextResponse } from 'next/server';
import DodoPayments from 'dodopayments';
import { issueLifetimeLicenseKey, signSingleUnlockToken } from '@/lib/licensing';

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('session_id')?.trim();
  const paymentIdParam = req.nextUrl.searchParams.get('payment_id')?.trim();

  if (!sessionId && !paymentIdParam) {
    return NextResponse.json({ error: 'Missing session_id or payment_id' }, { status: 400 });
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Dodo Payments is not configured on this server' }, { status: 503 });
  }

  const environment =
    process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode' ? 'live_mode' : 'test_mode';

  const dodo = new DodoPayments({
    bearerToken: apiKey,
    environment,
  });

  let resolvedPaymentId = paymentIdParam || '';
  if (sessionId) {
    const status = await dodo.checkoutSessions.retrieve(sessionId);
    if (status.payment_status !== 'succeeded' || !status.payment_id) {
      return NextResponse.json({ error: 'Payment not completed' }, { status: 402 });
    }
    resolvedPaymentId = status.payment_id;
  }

  const payment = await dodo.payments.retrieve(resolvedPaymentId);
  if (payment.status !== 'succeeded') {
    return NextResponse.json({ error: 'Payment not completed' }, { status: 402 });
  }

  const plan = payment.metadata?.plan === 'lifetime' ? 'lifetime' : 'single';
  if (plan === 'lifetime') {
    const licenseKey = issueLifetimeLicenseKey(payment.payment_id);
    return NextResponse.json({ ok: true, plan: 'lifetime', licenseKey });
  }

  const fingerprint =
    typeof payment.metadata?.fingerprint === 'string' ? payment.metadata.fingerprint : '';
  if (!fingerprint) {
    return NextResponse.json({ error: 'Missing file fingerprint in payment metadata' }, { status: 400 });
  }

  const token = signSingleUnlockToken(fingerprint);
  return NextResponse.json({ ok: true, plan: 'single', fingerprint, token });
}
