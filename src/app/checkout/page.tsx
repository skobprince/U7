import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const viewer = await getViewer();
  return (
    <Container className="py-8">
      <PageHeader title="Checkout" description="Tell the seller who you are and how you want your order." />
      <CheckoutForm
        defaults={{ customerName: viewer?.fullName ?? "", customerPhone: viewer?.phone ?? "" }}
        signedIn={Boolean(viewer)}
        demo={!isSupabaseConfigured()}
      />
    </Container>
  );
}
