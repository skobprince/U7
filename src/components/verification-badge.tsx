import { VERIFICATION_LABELS } from "@/lib/constants";
import type { VerificationStatus } from "@/lib/types";
import { ClockIcon, InfoIcon, VerifiedIcon } from "./icons";
import { cn } from "./ui";

/**
 * Shows a seller's verification status. The green "Verified seller" badge is
 * shown ONLY when the database says the seller is verified.
 */
export function VerificationBadge({
  status,
  size = "sm",
  showUnverified = true,
}: {
  status: VerificationStatus;
  size?: "sm" | "md";
  /** On product cards we only show the badge for verified sellers. */
  showUnverified?: boolean;
}) {
  if (status !== "verified" && !showUnverified) return null;

  const sizing = size === "md" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs";
  const label = VERIFICATION_LABELS[status];

  if (status === "verified") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full bg-brand-100 font-semibold text-brand-800",
          sizing,
        )}
      >
        <VerifiedIcon className="shrink-0" /> {label}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-medium",
        status === "pending" ? "bg-gold-100 text-ink" : "bg-gray-100 text-muted",
        sizing,
      )}
    >
      {status === "pending" ? <ClockIcon className="shrink-0" /> : <InfoIcon className="shrink-0" />}
      {label}
    </span>
  );
}
