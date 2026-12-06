import type { Metadata } from "next";
import { StoreIcon, VerifiedIcon } from "@/components/icons";
import { ButtonLink, Container, Notice } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Sell on U7",
  description: "List your products on U7 and reach customers across Ghana.",
};

const steps = [
  { title: "Create an account", text: "Sign up with your email. It is free." },
  {
    title: "Set up your seller profile",
    text: "Add your business name, phone number and location, and upload your business registration certificate.",
  },
  { title: "List your products", text: "Add photos, a price in cedis, and delivery or pickup details." },
  {
    title: "Get paid safely",
    text: "Customers pay on U7. Deliver the order and we send the money to your Mobile Money wallet.",
  },
];

export default async function SellPage() {
  const viewer = await getViewer();
  const cta = viewer
    ? { href: "/seller", label: viewer.seller ? "Go to your seller dashboard" : "Set up your seller profile" }
    : { href: "/sign-up?next=/seller/profile", label: "Create a seller account" };

  return (
    <Container className="space-y-10 py-10">
      <section className="grid gap-8 lg:grid-cols-2 lg:items-center">
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-700">
            <StoreIcon /> For Ghanaian businesses
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Sell on U7</h1>
          <p className="text-lg text-muted">
            Reach customers across Ghana. List your products for free, show your prices in cedis, and
            get paid safely: customers pay on U7 and we send you the money after delivery.
          </p>
          {isSupabaseConfigured() ? (
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={cta.href}>{cta.label}</ButtonLink>
              {!viewer ? (
                <ButtonLink href="/sign-in?next=/seller" variant="secondary">
                  I already have an account
                </ButtonLink>
              ) : null}
            </div>
          ) : (
            <Notice tone="warning" title="Seller accounts are off in demo mode">
              Connect Supabase (see the README) to let sellers sign up.
            </Notice>
          )}
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-line bg-white p-5">
              <span className="flex size-8 items-center justify-center rounded-full bg-gold-400 text-sm font-bold">
                {index + 1}
              </span>
              <p className="mt-3 font-semibold">{step.title}</p>
              <p className="mt-1 text-sm text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold">
          <VerifiedIcon className="text-brand-700" /> Get a verified badge
        </h2>
        <p className="text-muted">
          Customers trust verified sellers more. After you set up your profile and upload your business
          registration certificate (from the Registrar of Companies), ask U7 to review your business. We
          check your details and documents and may call you. Your documents stay private. Until the review is finished, your
          profile shows &ldquo;Not yet verified&rdquo; or &ldquo;Verification pending&rdquo;.
        </p>
      </section>
    </Container>
  );
}
