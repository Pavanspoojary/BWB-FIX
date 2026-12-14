import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { PRICING, PlanTier, signSingleUnlockToken, issueLifetimeLicenseKey } from '@/lib/licensing';

interface CheckoutBody {
  plan?: PlanTier;
  fingerprint?: string;
  fileName?: string;
  returnPath?: string;
}

export async function POST(req: NextRequest) {
  let body: CheckoutBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request' }, { status: 400 });
  }

  const plan: PlanTier = body.plan === 'lifetime' ? 'lifetime' : 'single';
  const fingerprint = typeof body.fingerprint === 'string' ? body.fingerprint.trim() : '';
  const returnPath = typeof body.returnPath === 'string' && body.returnPath.startsWith('/')
    ? body.returnPath
    : '/#fix';

  if (plan === 'single' && !/^[0-9a-f]{64}$/i.test(fingerprint)) {
    return NextResponse.json({ error: 'Valid file fingerprint required for single repair' }, { status: 400 });
  }

  const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const stripeKey = process.env.STRIPE_SECRET_KEY;

  // Local test/demo mode when Stripe API key is not configured
  if (!stripeKey) {
    if (plan === 'single') {
      const token = signSingleUnlockToken(fingerprint);
      return NextResponse.json({
        mode: 'demo',
        plan,
        token,
        fingerprint,
        message: 'Demo checkout completed (set STRIPE_SECRET_KEY for live Stripe payments).',
      });
    }
    const licenseKey = issueLifetimeLicenseKey();
    return NextResponse.json({
      mode: 'demo',
      plan,
      licenseKey,
      message: 'Demo checkout completed (set STRIPE_SECRET_KEY for live Stripe payments).',
    });
  }

  const stripe = new Stripe(stripeKey);
  const tier = PRICING[plan];
  const separator = returnPath.includes('?') ? '&' : '?';

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        price_data: {
          currency: 'usd',
          unit_amount: tier.amountCents,
          product_data: {
            name: `BWB Repair — ${tier.name}`,
            description:
              plan === 'single'
                ? `Original-quality local video recovery${body.fileName ? ` (${body.fileName})` : ''}`
                : 'Unlimited local video repairs, all supported formats, future engine updates',
          },
        },
        quantity: 1,
      },
    ],
    metadata: {
      plan,
      fingerprint,
    },
    success_url: `${origin}${returnPath}${separator}session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${returnPath}${separator}canceled=1`,
  });

  return NextResponse.json({
    mode: 'stripe',
    url: session.url,
    sessionId: session.id,
  });
}
