import { NextRequest, NextResponse } from 'next/server';
import { paymentsEnabled, verifyLifetimeLicenseKey, verifySingleUnlockToken } from '@/lib/licensing';

export async function POST(req: NextRequest) {
  let body: { licenseKey?: string; token?: string; fingerprint?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  if (!body) return NextResponse.json({ valid: false }, { status: 400 });
  if (!paymentsEnabled()) {
    return NextResponse.json({ valid: false, plan: null });
  }
  if (typeof body.licenseKey === 'string' && body.licenseKey.trim()) {
    const valid = verifyLifetimeLicenseKey(body.licenseKey);
    return NextResponse.json({ valid, plan: valid ? 'lifetime' : null });
  }

  if (typeof body.token === 'string' && typeof body.fingerprint === 'string') {
    const valid = verifySingleUnlockToken(body.token, body.fingerprint);
    return NextResponse.json({ valid, plan: valid ? 'single' : null });
  }

  return NextResponse.json({ valid: false }, { status: 400 });
}
