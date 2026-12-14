"use client";

import { useActionState, useId, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice, buttonStyles, cn } from "@/components/ui";
import { formatCedis } from "@/lib/format";
import {
  sellerAcceptRefundAction,
  sellerConfirmReturnAction,
  sellerRequestReturnAction,
  type TrackingFormState,
} from "../../actions";

const initial: TrackingFormState = { status: "idle" };
const input = "block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base sm:text-sm";

/** Agree with the buyer and refund straight away. */
export function AcceptRefundForm({ orderId, total }: { orderId: string; total: number }) {
  return (
    <form
      action={sellerAcceptRefundAction}
      className="space-y-2"
      onSubmit={(e) => {
        if (!window.confirm(`Refund the buyer ${formatCedis(total)} now? You will not be paid for this order.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <label htmlFor={`accept-${orderId}`} className="block text-sm font-medium">
        Message to the buyer <span className="font-normal text-muted">(optional)</span>
      </label>
      <input id={`accept-${orderId}`} name="note" maxLength={500} placeholder="For example: Sorry, we sent the wrong size." className={input} />
      <SubmitButton variant="danger" pendingLabel="Refunding…">
        Agree and refund the buyer
      </SubmitButton>
    </form>
  );
}

/** Ask for the item back before refunding. */
export function RequestReturnForm({ orderId, defaultAddress }: { orderId: string; defaultAddress: string }) {
  const [state, formAction] = useActionState(sellerRequestReturnAction, initial);
  const id = useId();
  return (
    <form action={formAction} className="space-y-3" noValidate>
      <input type="hidden" name="orderId" value={orderId} />
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <div className="space-y-1.5">
        <label htmlFor={`${id}-address`} className="block text-sm font-medium">
          Where should the buyer send it?
        </label>
        <input id={`${id}-address`} name="address" required minLength={5} maxLength={300} defaultValue={defaultAddress} className={input} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-instructions`} className="block text-sm font-medium">
          Instructions <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id={`${id}-instructions`}
          name="instructions"
          rows={2}
          maxLength={500}
          placeholder="For example: Send by VIP to Kumasi and call me on arrival. Include the box and charger."
          className={input}
        />
      </div>
      <SubmitButton variant="secondary" pendingLabel="Sending…">
        Ask for the item back
      </SubmitButton>
    </form>
  );
}

/** The returned item arrived (refund the buyer) or did not / is not right. */
export function ConfirmReturnForm({ orderId, total, canReportProblem }: { orderId: string; total: number; canReportProblem: boolean }) {
  const [state, formAction] = useActionState(sellerConfirmReturnAction, initial);
  const [problem, setProblem] = useState(false);
  const id = useId();
  return (
    <div className="space-y-3">
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
      {!problem ? (
        <div className="flex flex-wrap gap-2">
          <form
            action={formAction}
            onSubmit={(e) => {
              if (!window.confirm(`Do you have the item back? The buyer will be refunded ${formatCedis(total)}.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="received" value="yes" />
            <SubmitButton pendingLabel="Saving…">I received the returned item</SubmitButton>
          </form>
          {canReportProblem ? (
            <button type="button" onClick={() => setProblem(true)} className={cn(buttonStyles.danger)}>
              Not received / not as sent
            </button>
          ) : null}
        </div>
      ) : (
        <form action={formAction} className="space-y-2" noValidate>
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="received" value="no" />
          <label htmlFor={`${id}-note`} className="block text-sm font-medium">
            What is wrong with the return?
          </label>
          <textarea
            id={`${id}-note`}
            name="note"
            rows={3}
            minLength={10}
            maxLength={500}
            required
            placeholder="For example: Nothing has arrived at the VIP station after 5 days, or the box was empty."
            className={input}
          />
          <p className="text-xs text-muted">The money stays on hold and U7 will review it with you and the buyer.</p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton variant="danger" pendingLabel="Sending…">
              Report the problem
            </SubmitButton>
            <button type="button" onClick={() => setProblem(false)} className={buttonStyles.ghost}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
