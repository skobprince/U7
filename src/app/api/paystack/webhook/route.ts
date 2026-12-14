import { checkRefund, confirmPayment, recordTransferEvent } from "@/lib/payments/escrow";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { isValidWebhookSignature } from "@/lib/payments/paystack";

// Paystack calls this after payments and transfers. Set it in the Paystack
// dashboard: Settings -> API Keys & Webhooks -> Webhook URL:
//   https://YOUR-DOMAIN/api/paystack/webhook
export async function POST(request: Request) {
  if (!isPaymentsConfigured()) return new Response("Payments are not configured", { status: 503 });

  const raw = await request.text();
  if (!(await isValidWebhookSignature(raw, request.headers.get("x-paystack-signature")))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const data = event.data ?? {};

  try {
    if (event.event === "charge.success" && typeof data.reference === "string") {
      // Re-check with Paystack instead of trusting the webhook body.
      await confirmPayment(data.reference);
    } else if (
      event.event === "transfer.success" ||
      event.event === "transfer.failed" ||
      event.event === "transfer.reversed"
    ) {
      await recordTransferEvent(event.event, data as { reference?: string; transfer_code?: string });
    } else if (typeof event.event === "string" && event.event.startsWith("refund.")) {
      // Re-check with Paystack instead of trusting the webhook body.
      const id = data.id ?? data.refund_reference;
      if (typeof id === "string" || typeof id === "number") await checkRefund(String(id));
    }
  } catch (error) {
    console.error("Paystack webhook failed", event.event, error);
    return new Response("Error", { status: 500 }); // Paystack will retry
  }

  return new Response("OK");
}
