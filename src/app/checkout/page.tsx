import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { isPaymentsConfigured, isPaystackTestMode } from "@/lib/payments/config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const demo = !isSupabaseConfigured();
  const viewer = await getViewer();
  // Paying needs an account, so the customer can confirm delivery or report a
  // problem before the money is released.
  if (!demo && !viewer) redirect("/sign-in?next=/checkout");

  return (
    <Container className="py-8">
      <PageHeader title="Checkout" description="Pay securely on U7. The seller is paid only after you receive your order." />
      <CheckoutForm
        defaults={{ customerName: viewer?.fullName ?? "", customerPhone: viewer?.phone ?? "" }}
        demo={demo}
        paymentsReady={demo || isPaymentsConfigured()}
        testMode={!demo && isPaystackTestMode()}
      />
    </Container>
  );
}
