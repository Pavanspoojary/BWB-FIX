import { NextRequest, NextResponse } from 'next/server';
import DodoPayments from 'dodopayments';
import { PlanTier, issueLifetimeLicenseKey, signSingleUnlockToken } from '@/lib/licensing';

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

  const apiKey = process.env.DODO_PAYMENTS_API_KEY;
  const productId =
    plan === 'lifetime'
      ? process.env.DODO_PRODUCT_LIFETIME_ID
      : process.env.DODO_PRODUCT_SINGLE_ID;

  // Local test/demo mode when Dodo Payments keys or product IDs are not configured
  if (!apiKey || !productId) {
    if (plan === 'single') {
      const token = signSingleUnlockToken(fingerprint);
      return NextResponse.json({
        mode: 'demo',
        plan,
        token,
        fingerprint,
        message: 'Demo checkout completed (set DODO_PAYMENTS_API_KEY and Dodo product IDs for live payments).',
      });
    }
    const licenseKey = issueLifetimeLicenseKey();
    return NextResponse.json({
      mode: 'demo',
      plan,
      licenseKey,
      message: 'Demo checkout completed (set DODO_PAYMENTS_API_KEY and Dodo product IDs for live payments).',
    });
  }

  const environment =
    process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode' ? 'live_mode' : 'test_mode';

  const dodo = new DodoPayments({
    bearerToken: apiKey,
    environment,
  });

  const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const [rawPath, hashPart] = returnPath.split('#');
  const basePath = rawPath || '/';
  const separator = basePath.includes('?') ? '&' : '?';
  const hashSuffix = hashPart ? `#${hashPart}` : '';

  const session = await dodo.checkoutSessions.create({
    product_cart: [{ product_id: productId, quantity: 1 }],
    return_url: `${origin}${basePath}${separator}session_id={CHECKOUT_SESSION_ID}${hashSuffix}`,
    cancel_url: `${origin}${basePath}${separator}canceled=1${hashSuffix}`,
    metadata: {
      plan,
      fingerprint,
      fileName: body.fileName || '',
    },
  });

  return NextResponse.json({
    mode: 'dodo',
    url: session.checkout_url,
    sessionId: session.session_id,
  });
}
