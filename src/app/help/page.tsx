import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChatIcon, MoneyIcon, ReturnIcon, ShieldIcon, TruckIcon, VerifiedIcon } from "@/components/icons";
import { Container, PageHeader } from "@/components/ui";
import { PAYMENT_SAFETY_MESSAGE, SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/constants";
import { formatCedis } from "@/lib/format";
import { VAT_LAW, VAT_PARTS, VAT_REGISTRATION_THRESHOLD } from "@/lib/vat";

export const metadata: Metadata = {
  title: "Help, returns and safety",
  description: "How ordering, payment, delivery, returns and seller verification work on U7.",
};

const sections: { id: string; title: string; icon: ReactNode; body: ReactNode }[] = [
  {
    id: "ordering",
    title: "How ordering works",
    icon: <TruckIcon />,
    body: (
      <ol className="list-decimal space-y-2 pl-5">
        <li>Find a product and check the price, delivery fee and pickup location.</li>
        <li>Add it to your cart, sign in, and enter your name, phone number and location.</li>
        <li>Choose delivery or pickup, then pay securely on U7 with Mobile Money or a card.</li>
        <li>You get an order reference (for example U7-7KQ4MZ). The seller confirms and may call you.</li>
        <li>Receive or collect your item, check it, then tap &ldquo;I received my order&rdquo; so the seller is paid.</li>
      </ol>
    ),
  },
  {
    id: "payment",
    title: "Paying for your order",
    icon: <MoneyIcon />,
    body: (
      <>
        <p>
          <strong>{PAYMENT_SAFETY_MESSAGE}</strong>
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>At checkout you pay with <strong>Mobile Money</strong> (MTN, Telecel, AirtelTigo) or a <strong>card</strong> on the secure Paystack page.</li>
          <li>U7 holds the money. The seller can see that you have paid, but does not receive the money yet.</li>
          <li>When your order arrives, check it, then tap <strong>I received my order</strong> in My orders. The seller is paid.</li>
          <li>If something is wrong, tap <strong>Report a problem</strong>. The money stays on hold while U7 reviews it, and we can refund you.</li>
          <li>If you do nothing, the money is released to the seller 3 days after they mark the order delivered.</li>
          <li>If the seller cancels your order, you get all your money back.</li>
        </ul>
      </>
    ),
  },
  {
    id: "vat",
    title: "VAT and prices",
    icon: <MoneyIcon />,
    body: (
      <>
        <p>
          Prices on U7 are the full price you pay for the item. Delivery is shown separately at checkout. Nothing
          is added at the end.
        </p>
        <p>
          Some sellers are <strong>registered for VAT</strong> with the Ghana Revenue Authority. Their prices
          already include VAT at 20% ({VAT_PARTS.map((p) => `${p.name} ${p.rate}%`).join(", ")}), under the{" "}
          {VAT_LAW}. You see the VAT amount on the product page, at checkout and in My orders, with the seller&apos;s
          VAT number.
        </p>
        <p>
          Smaller businesses that are not registered (sales of goods under{" "}
          {formatCedis(VAT_REGISTRATION_THRESHOLD)} a year) do not charge VAT. If a seller asks you for extra money
          &ldquo;for VAT&rdquo; outside U7, do not pay it and tell U7.
        </p>
      </>
    ),
  },
  {
    id: "returns",
    title: "Returns and refunds",
    icon: <ReturnIcon />,
    body: (
      <>
        <p>
          If your order does not arrive, or it is damaged or not as described, tap <strong>Report a problem</strong> in
          My orders <strong>before</strong> you confirm you received it. U7 holds your money while we review it and can
          refund you in full.
        </p>
        <p>After you report a problem, the seller can:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Refund you straight away</strong>, if there is nothing to send back.</li>
          <li>
            <strong>Ask for the item back first.</strong> U7 shows you where to send it. When you have sent it, tap
            &ldquo;I&apos;ve sent it back&rdquo; and add the waybill or a photo. You are refunded as soon as the seller
            confirms they have it.
          </li>
        </ul>
        <p>
          If the seller disagrees, or says the return did not arrive, U7 reviews it and decides. Your money stays on
          hold the whole time. Keep the waybill or a photo of the parcel as proof.
        </p>
        <p>For returns after you have confirmed you received the order, each seller sets their own rules. Ask the seller:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Can I return the item if it is damaged or not as described?</li>
          <li>How many days do I have to return it?</li>
          <li>Who pays for delivery on a return?</li>
        </ul>
        <p>
          Check your item when it arrives, before the rider leaves. If a seller refuses to help, contact U7
          with your order reference and we will follow up with them.
        </p>
      </>
    ),
  },
  {
    id: "safety",
    title: "Shopping safely",
    icon: <ShieldIcon />,
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Prefer sellers with the green <strong>Verified seller</strong> badge.</li>
        <li><strong>Always pay inside U7.</strong> Never pay a seller directly, even if they offer a discount. Money paid outside U7 is not protected.</li>
        <li>Only tap &ldquo;I received my order&rdquo; after you have the item and have checked it.</li>
        <li>U7 staff will never ask you for your MoMo PIN, or to send money to them or to a seller.</li>
        <li>Meet in busy public places for pickups, during the day if you can.</li>
        <li>Keep your order reference and any messages with the seller.</li>
      </ul>
    ),
  },
  {
    id: "verification",
    title: "What “Verified seller” means",
    icon: <VerifiedIcon />,
    body: (
      <>
        <p>
          A seller gets the badge only after the U7 team reviews their business details, such as
          their phone number, location and ID or business registration. Sellers cannot give
          themselves the badge.
        </p>
        <p>
          &ldquo;Verification pending&rdquo; means the seller has asked to be reviewed but U7 has not
          finished. &ldquo;Not yet verified&rdquo; means U7 has not checked the business. You can still
          buy from them, but take extra care.
        </p>
        <p>
          Sellers: <Link href="/sell" className="font-semibold underline">create a seller profile</Link>, then
          tap &ldquo;Ask U7 to verify my business&rdquo; on your dashboard.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact U7",
    icon: <ChatIcon />,
    body: (
      <>
        <p>
          For problems with an order, or to report a listing or seller, call{" "}
          <strong>{SUPPORT_PHONE}</strong> or email <strong>{SUPPORT_EMAIL}</strong>. Include your order
          reference if you have one.
        </p>
        <p>We reply Monday to Saturday, 8am to 6pm.</p>
        <p>For questions about a product, contact the seller directly using the buttons on the product page.</p>
      </>
    ),
  },
];

export default function HelpPage() {
  return (
    <Container className="py-8">
      <PageHeader title="Help and safety" description="Simple answers about buying and selling on U7." />
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Help topics" className="lg:sticky lg:top-28 lg:self-start">
          <ul className="flex flex-wrap gap-2 lg:flex-col">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="block rounded-lg border border-line bg-white px-3 py-2 text-sm hover:bg-brand-50 lg:border-0 lg:bg-transparent">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-4">
          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-32 rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 id={`${s.id}-title`} className="mb-3 flex items-center gap-2 text-lg font-semibold">
                <span className="text-brand-700">{s.icon}</span> {s.title}
              </h2>
              <div className="space-y-3 text-sm leading-relaxed text-ink/90 sm:text-base">{s.body}</div>
            </section>
          ))}
        </div>
      </div>
    </Container>
  );
}
