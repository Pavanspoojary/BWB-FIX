import { NextRequest, NextResponse } from 'next/server';
import DodoPayments from 'dodopayments';
import { signingConfigured, issueLifetimeLicenseKey, signSingleUnlockToken } from '@/lib/licensing';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const plan = body?.plan;
  if (plan !== 'single' && plan !== 'lifetime') {
    return NextResponse.json({ error: 'Choose a repair plan.' }, { status: 400 });
  }
  const fingerprint = plan === 'single' ? body.fingerprint : '';
  if (typeof fingerprint !== 'string' || (plan === 'single' && !/^[0-9a-f]{64}$/.test(fingerprint))) {
    return NextResponse.json({ error: 'Valid file fingerprint required.' }, { status: 400 });
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY;
  const single = process.env.DODO_PRODUCT_SINGLE_ID;
  const lifetime = process.env.DODO_PRODUCT_LIFETIME_ID;
  const environment = process.env.DODO_PAYMENTS_ENVIRONMENT;
  if (process.env.NODE_ENV === 'development' && !apiKey) {
    return NextResponse.json(plan === 'single'
      ? { mode: 'demo', plan, fingerprint, token: signSingleUnlockToken(fingerprint) }
      : { mode: 'demo', plan, licenseKey: issueLifetimeLicenseKey() });
  }
  if (!signingConfigured() || !apiKey || !single || !lifetime || single === lifetime ||
      (environment !== 'test_mode' && environment !== 'live_mode')) {
    return NextResponse.json({ error: 'Checkout is not configured.' }, { status: 503 });
  }

  try {
    const dodo = new DodoPayments({ bearerToken: apiKey, environment });
    // Keep the provider session in a first-party cookie. No URL template substitution required.
    const checkout = crypto.randomUUID();
    // IndexedDB and the checkout cookie belong to the origin that started the repair.
    const origin = req.nextUrl.origin;
    const allowedOrigins = new Set(['https://bwb-fix.vercel.app', 'https://fix.builtwhilebroke.tech']);
    if (process.env.NEXT_PUBLIC_APP_URL) allowedOrigins.add(new URL(process.env.NEXT_PUBLIC_APP_URL).origin);
    if (process.env.NODE_ENV === 'production' && !allowedOrigins.has(origin)) {
      return NextResponse.json({ error: 'Open the main BWB Repair site to check out.' }, { status: 400 });
    }
    const session = await dodo.checkoutSessions.create({
      product_cart: [{ product_id: plan === 'single' ? single : lifetime, quantity: 1 }],
      return_url: `${origin}/?checkout=${checkout}`,
      cancel_url: `${origin}/?canceled=1#fix`,
      metadata: plan === 'single' ? { plan, fingerprint } : { plan },
    });
    if (!session.checkout_url || !session.session_id) throw new Error('Missing checkout');
    const response = NextResponse.json({ mode: 'dodo', url: session.checkout_url });
    response.cookies.set(`bwb-${checkout}`, session.session_id, {
      httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', path: '/api/unlock', maxAge: 86400,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Dodo checkout unavailable. Try again later.' }, { status: 502 });
  }
}
