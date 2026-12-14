import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { issueLifetimeLicenseKey, signSingleUnlockToken } from '@/lib/licensing';

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('session_id')?.trim();
  if (!sessionId) {
    return NextResponse.json({ error: 'Missing session_id' }, { status: 400 });
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return NextResponse.json({ error: 'Stripe is not configured on this server' }, { status: 503 });
  }

  const stripe = new Stripe(stripeKey);
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status !== 'paid') {
    return NextResponse.json({ error: 'Payment not completed' }, { status: 402 });
  }

  const plan = session.metadata?.plan === 'lifetime' ? 'lifetime' : 'single';
  if (plan === 'lifetime') {
    const licenseKey = issueLifetimeLicenseKey(session.id);
    return NextResponse.json({ ok: true, plan: 'lifetime', licenseKey });
  }

  const fingerprint = session.metadata?.fingerprint || '';
  if (!fingerprint) {
    return NextResponse.json({ error: 'Missing file fingerprint in session metadata' }, { status: 400 });
  }

  const token = signSingleUnlockToken(fingerprint);
  return NextResponse.json({ ok: true, plan: 'single', fingerprint, token });
}
