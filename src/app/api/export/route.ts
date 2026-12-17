import DodoPayments from 'dodopayments';
import { lifetimePaymentId, singlePaymentId, paidPlan, paymentsEnabled } from '@/lib/licensing';

declare const __BWB_EXPORT_WORKER__: string;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const fingerprint = body?.fingerprint;
  if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)) {
    return Response.json({ error: 'Missing file fingerprint.' }, { status: 400 });
  }
  const denied = () => Response.json({ error: 'A valid paid repair is required.' }, { status: 403 });
  if (!paymentsEnabled()) return denied();
  const lifetime = typeof body.licenseKey === 'string';
  const id = lifetime ? lifetimePaymentId(body.licenseKey)
    : typeof body.token === 'string' && singlePaymentId(body.token, fingerprint);
  if (!id) return denied();

  // Recheck the original transaction on every export, including refunds.
  try {
    const dodo = new DodoPayments({
      bearerToken: process.env.DODO_PAYMENTS_API_KEY,
      environment: process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode' ? 'live_mode' : 'test_mode',
    });
    const payment = await dodo.payments.retrieve(id);
    const plan = paidPlan(payment, process.env.DODO_PRODUCT_SINGLE_ID, process.env.DODO_PRODUCT_LIFETIME_ID);
    if (payment.payment_id !== id || plan !== (lifetime ? 'lifetime' : 'single')) return denied();
    if (!lifetime && (payment.metadata.fingerprint !== fingerprint ||
        !(Date.parse(payment.created_at) + 7 * 86400000 > Date.now()))) return denied();
  } catch {
    return Response.json({ error: 'Payment verification unavailable. Retry without paying again.' }, { status: 503 });
  }

  return new Response(`const authorizedFingerprint = "${fingerprint}";\n${__BWB_EXPORT_WORKER__}`, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
