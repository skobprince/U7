"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { buttonStyles, cn } from "@/components/ui";
import type { Order } from "@/lib/types";
import { confirmReceivedAction, reportProblemAction } from "./actions";

const AUTO_RELEASE_DAYS = 3;

/** Buttons a customer sees while U7 is holding their money for an order. */
export function CustomerOrderActions({ order }: { order: Order }) {
  const [reporting, setReporting] = useState(false);
  if (order.paymentMethod !== "in_app" || order.escrowStatus !== "held") return null;

  const releaseDate = order.deliveredAt
    ? new Date(new Date(order.deliveredAt).getTime() + AUTO_RELEASE_DAYS * 24 * 60 * 60 * 1000)
    : null;

  return (
    <div className="space-y-3 rounded-xl bg-canvas p-3 text-sm">
      <p className="text-ink/90">
        {releaseDate
          ? `The seller marked this order as delivered. Check your items. The money will be released to the seller on ${releaseDate.toLocaleDateString("en-GH", { day: "numeric", month: "long" })} unless you report a problem.`
          : "U7 is holding your money. Tap the button below only after you have received and checked your order."}
      </p>
      {!reporting ? (
        <div className="flex flex-wrap gap-2">
          <form
            action={confirmReceivedAction}
            onSubmit={(e) => {
              if (!window.confirm("Have you received your order and checked it? The seller will be paid now.")) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="orderId" value={order.id} />
            <SubmitButton className="min-h-10 py-1.5" pendingLabel="Saving…">
              I received my order
            </SubmitButton>
          </form>
          <button
            type="button"
            onClick={() => setReporting(true)}
            className={cn(buttonStyles.danger, "min-h-10 py-1.5")}
          >
            Report a problem
          </button>
        </div>
      ) : (
        <form action={reportProblemAction} className="space-y-2">
          <input type="hidden" name="orderId" value={order.id} />
          <label htmlFor={`reason-${order.id}`} className="block font-medium">
            What is wrong with your order?
          </label>
          <textarea
            id={`reason-${order.id}`}
            name="reason"
            required
            minLength={10}
            maxLength={1000}
            rows={3}
            placeholder="For example: The item has not arrived, or it is damaged or different from the photos."
            className="w-full rounded-xl border border-line bg-white px-3 py-2"
          />
          <p className="text-xs text-muted">
            The money stays on hold while U7 reviews it. We may call you and the seller.
          </p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton variant="danger" className="min-h-10 py-1.5" pendingLabel="Sending…">
              Send problem report
            </SubmitButton>
            <button type="button" onClick={() => setReporting(false)} className={cn(buttonStyles.ghost, "min-h-10 py-1.5")}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
