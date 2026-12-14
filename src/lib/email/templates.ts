// Plain, mobile-friendly order emails (HTML + text). All customer- and
// seller-entered text is escaped.
import { COURIER_LABELS, STATION_COURIERS } from "../constants";
import { formatCedis, formatPhone } from "../format";
import type { Courier } from "../types";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function day(iso: string) {
  return new Intl.DateTimeFormat("en-GH", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Accra" }).format(
    new Date(`${iso}T12:00:00Z`),
  );
}

export type EmailItem = { name: string; quantity: number; size: string | null; colour: string | null; lineTotal: number };

function itemLine(i: EmailItem) {
  const options = [i.size ? `Size ${i.size}` : null, i.colour].filter(Boolean).join(", ");
  return `${i.quantity} × ${i.name}${options ? ` (${options})` : ""}: ${formatCedis(i.lineTotal)}`;
}

function layout(title: string, bodyHtml: string, button: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f6f4;font-family:Arial,Helvetica,sans-serif;color:#17201b">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="font-size:22px;font-weight:800;color:#0b5a32;margin-bottom:16px"><span style="background:#fcd116;color:#17201b;border-radius:8px;padding:2px 8px">U7</span> U7</div>
<div style="background:#fff;border-radius:16px;padding:24px;border:1px solid #e3e8e4">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${bodyHtml}
<p style="margin:24px 0 0"><a href="${esc(button.url)}" style="display:inline-block;background:#0b6b3a;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">${esc(button.label)}</a></p>
</div>
<p style="font-size:12px;color:#5b665f;margin-top:16px">Always pay inside U7. U7 staff will never ask for your MoMo PIN or ask you to send money.</p>
</div></body></html>`;
}

const p = (html: string) => `<p style="margin:0 0 10px;line-height:1.5">${html}</p>`;
const list = (items: EmailItem[]) =>
  `<ul style="margin:0 0 12px;padding-left:18px;line-height:1.6">${items.map((i) => `<li>${esc(itemLine(i))}</li>`).join("")}</ul>`;

export function sellerOrderPaidEmail(input: {
  businessName: string;
  reference: string;
  customerName: string;
  customerPhone: string;
  delivery: "delivery" | "pickup";
  location: string;
  items: EmailItem[];
  payoutAmount: number | null;
  url: string;
}) {
  const subject = `New paid order ${input.reference} on U7`;
  const how = input.delivery === "pickup" ? "Pickup" : "Delivery";
  const html = layout(
    "You have a new paid order",
    p(`Hello ${esc(input.businessName)}, <strong>${esc(input.customerName)}</strong> has paid for order <strong>${esc(input.reference)}</strong>. U7 is holding the money until they receive it.`) +
      list(input.items) +
      p(`${how}: ${esc(input.location)}<br>Customer phone: ${esc(formatPhone(input.customerPhone))}`) +
      (input.payoutAmount !== null ? p(`You will receive <strong>${esc(formatCedis(input.payoutAmount))}</strong> after the customer confirms.`) : "") +
      p("Next: confirm the order, pack it, and add the delivery details in U7."),
    { label: "Open the order", url: input.url },
  );
  const text = [
    `New paid order ${input.reference}`,
    `${input.customerName} has paid. U7 is holding the money until they receive it.`,
    ...input.items.map(itemLine),
    `${how}: ${input.location}`,
    `Customer phone: ${formatPhone(input.customerPhone)}`,
    input.payoutAmount !== null ? `You will receive ${formatCedis(input.payoutAmount)} after the customer confirms.` : "",
    `Open the order: ${input.url}`,
  ]
    .filter(Boolean)
    .join("\n");
  return { subject, html, text };
}

export function buyerOrderSentEmail(input: {
  customerName: string;
  reference: string;
  sellerName: string;
  courier: Courier | null;
  courierName: string | null;
  courierPhone: string | null;
  trackingNumber: string | null;
  pickupPoint: string | null;
  expectedDelivery: string | null;
  url: string;
}) {
  const pickup = input.courier === "pickup";
  const station = input.courier !== null && STATION_COURIERS.includes(input.courier);
  const subject = pickup ? `Your U7 order ${input.reference} is ready for pickup` : `Your U7 order ${input.reference} is on the way`;
  const details: string[] = [];
  if (input.courier && !pickup) details.push(`How: ${COURIER_LABELS[input.courier]}${input.courierName ? ` (${input.courierName})` : ""}`);
  if (input.trackingNumber) details.push(`${station ? "Waybill" : "Tracking"} number: ${input.trackingNumber}`);
  if (input.pickupPoint) details.push(`${pickup ? "Collect from" : "Collect at"}: ${input.pickupPoint}`);
  if (input.expectedDelivery) details.push(`${pickup || station ? "Ready from" : "Expected"}: ${day(input.expectedDelivery)}`);
  if (input.courierPhone) details.push(`Contact: ${formatPhone(input.courierPhone)}`);

  const html = layout(
    pickup ? "Your order is ready for pickup" : "Your order is on the way",
    p(`Hello ${esc(input.customerName)}, ${esc(input.sellerName)} has ${pickup ? "made your order ready for pickup" : "sent your order"} <strong>${esc(input.reference)}</strong>.`) +
      (details.length ? `<p style="margin:0 0 10px;line-height:1.6">${details.map(esc).join("<br>")}</p>` : "") +
      p(`<strong>Your delivery code is in U7.</strong> Give it to the ${pickup ? "seller" : "rider"} only when you have the parcel and have checked it. If something is wrong, tap "Report a problem" instead.`),
    { label: "Track your order", url: input.url },
  );
  const text = [
    subject,
    `${input.sellerName} has ${pickup ? "made your order ready for pickup" : "sent your order"}.`,
    ...details,
    `Your delivery code is in U7. Give it to the ${pickup ? "seller" : "rider"} only when you have the parcel and have checked it.`,
    `Track your order: ${input.url}`,
  ].join("\n");
  return { subject, html, text };
}

export function buyerOrderDeliveredEmail(input: {
  customerName: string;
  reference: string;
  sellerName: string;
  pickup: boolean;
  autoReleaseDays: number;
  url: string;
}) {
  const subject = `Your U7 order ${input.reference} was ${input.pickup ? "collected" : "delivered"}`;
  const html = layout(
    input.pickup ? "Your order was collected" : "Your order was delivered",
    p(`Hello ${esc(input.customerName)}, ${esc(input.sellerName)} has marked order <strong>${esc(input.reference)}</strong> as ${input.pickup ? "collected" : "delivered"} with your delivery code.`) +
      p(`If everything is fine, tap <strong>"I received my order"</strong> in U7 to pay the seller.`) +
      p(`If something is wrong, tap <strong>"Report a problem"</strong> within ${input.autoReleaseDays} days. After that, the money is paid to the seller automatically and U7 can no longer refund you.`),
    { label: "Open your order", url: input.url },
  );
  const text = [
    subject,
    `${input.sellerName} has marked your order as ${input.pickup ? "collected" : "delivered"} with your delivery code.`,
    `If everything is fine, tap "I received my order" in U7.`,
    `If something is wrong, tap "Report a problem" within ${input.autoReleaseDays} days. After that the money is paid to the seller automatically.`,
    `Open your order: ${input.url}`,
  ].join("\n");
  return { subject, html, text };
}

export function buyerRefundStartedEmail(input: { customerName: string; reference: string; amount: number; url: string }) {
  const subject = `Refund of ${formatCedis(input.amount)} for U7 order ${input.reference} has started`;
  const html = layout(
    "Your refund has started",
    p(`Hello ${esc(input.customerName)}, U7 has sent a refund of <strong>${esc(formatCedis(input.amount))}</strong> for order <strong>${esc(input.reference)}</strong> to Paystack.`) +
      p("It goes back the way you paid. Mobile Money refunds usually arrive quickly; card refunds can take 5 to 10 working days to show on your statement.") +
      p("We will email you again when Paystack confirms the money has been returned."),
    { label: "View your order", url: input.url },
  );
  const text = [
    subject,
    `U7 has sent a refund of ${formatCedis(input.amount)} to Paystack. It goes back the way you paid.`,
    "Mobile Money refunds usually arrive quickly; card refunds can take 5 to 10 working days.",
    `View your order: ${input.url}`,
  ].join("\n");
  return { subject, html, text };
}

export function buyerRefundCompletedEmail(input: {
  customerName: string;
  reference: string;
  amount: number;
  refundId: string | null;
  url: string;
}) {
  const subject = `Your refund for U7 order ${input.reference} is complete`;
  const html = layout(
    "Your refund is complete",
    p(`Hello ${esc(input.customerName)}, Paystack has returned <strong>${esc(formatCedis(input.amount))}</strong> for order <strong>${esc(input.reference)}</strong> to your Mobile Money wallet or card.`) +
      (input.refundId ? p(`Refund reference: <strong>${esc(input.refundId)}</strong>`) : "") +
      p("If you cannot see it after 5 working days, contact your bank or MoMo provider with this reference, or contact U7."),
    { label: "View your order", url: input.url },
  );
  const text = [
    subject,
    `Paystack has returned ${formatCedis(input.amount)} to your Mobile Money wallet or card.`,
    input.refundId ? `Refund reference: ${input.refundId}` : "",
    "If you cannot see it after 5 working days, contact your bank or MoMo provider with this reference, or contact U7.",
    `View your order: ${input.url}`,
  ]
    .filter(Boolean)
    .join("\n");
  return { subject, html, text };
}

export function sellerProblemReportedEmail(input: { businessName: string; reference: string; customerName: string; reason: string; url: string }) {
  const subject = `A buyer reported a problem with order ${input.reference}`;
  const html = layout(
    "A buyer reported a problem",
    p(`Hello ${esc(input.businessName)}, ${esc(input.customerName)} reported a problem with order <strong>${esc(input.reference)}</strong>:`) +
      `<blockquote style="margin:0 0 12px;padding:10px 14px;background:#fdf1f1;border-radius:10px">${esc(input.reason)}</blockquote>` +
      p("The money stays on hold. In U7 you can agree and refund the buyer, or ask for the item back before refunding. If you disagree, U7 will review it."),
    { label: "Respond in U7", url: input.url },
  );
  const text = [subject, `${input.customerName}: ${input.reason}`, "The money stays on hold. Respond in U7:", input.url].join("\n");
  return { subject, html, text };
}

export function buyerReturnRequestedEmail(input: {
  customerName: string;
  reference: string;
  sellerName: string;
  address: string;
  instructions: string | null;
  url: string;
}) {
  const subject = `Send the item back to get your refund (order ${input.reference})`;
  const html = layout(
    "Please send the item back",
    p(`Hello ${esc(input.customerName)}, ${esc(input.sellerName)} has asked for the item from order <strong>${esc(input.reference)}</strong> back before refunding you.`) +
      p(`<strong>Send it to:</strong> ${esc(input.address)}`) +
      (input.instructions ? p(`<strong>Seller's instructions:</strong> ${esc(input.instructions)}`) : "") +
      p("When you have sent it, tap <strong>\"I've sent it back\"</strong> in U7 and add the waybill or a photo. You are refunded as soon as the seller confirms they have it. Your money stays on hold until then."),
    { label: "Open your order", url: input.url },
  );
  const text = [
    subject,
    `Send it to: ${input.address}`,
    input.instructions ? `Seller's instructions: ${input.instructions}` : "",
    `When you have sent it, tap "I've sent it back" in U7: ${input.url}`,
  ]
    .filter(Boolean)
    .join("\n");
  return { subject, html, text };
}

export function sellerReturnSentEmail(input: {
  businessName: string;
  reference: string;
  customerName: string;
  courier: string;
  tracking: string | null;
  url: string;
}) {
  const subject = `The buyer has sent back the item from order ${input.reference}`;
  const html = layout(
    "The item is on its way back",
    p(`Hello ${esc(input.businessName)}, ${esc(input.customerName)} has sent back the item from order <strong>${esc(input.reference)}</strong>.`) +
      p(`How: ${esc(input.courier)}${input.tracking ? `<br>Waybill / tracking: ${esc(input.tracking)}` : ""}`) +
      p("When you have it, tap <strong>\"I received the returned item\"</strong> in U7. The buyer is then refunded. If it does not arrive or is not as sent, report it in U7 so U7 can review."),
    { label: "Open the order", url: input.url },
  );
  const text = [subject, `How: ${input.courier}`, input.tracking ? `Waybill / tracking: ${input.tracking}` : "", `Open the order: ${input.url}`]
    .filter(Boolean)
    .join("\n");
  return { subject, html, text };
}
