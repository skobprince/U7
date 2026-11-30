import { formatPhone, telLink, whatsappLink } from "@/lib/format";
import type { SellerSummary } from "@/lib/types";
import { ChatIcon, PhoneIcon } from "./icons";
import { buttonStyles, cn } from "./ui";

/** Call and WhatsApp buttons for a seller. */
export function SellerContactButtons({
  seller,
  message,
  className,
}: {
  seller: Pick<SellerSummary, "phone" | "whatsapp" | "businessName">;
  message?: string;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2 sm:grid-cols-2", className)}>
      <a href={telLink(seller.phone)} className={buttonStyles.secondary}>
        <PhoneIcon /> Call {formatPhone(seller.phone)}
      </a>
      {seller.whatsapp ? (
        <a
          href={whatsappLink(seller.whatsapp, message)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonStyles.secondary}
        >
          <ChatIcon /> WhatsApp
          <span className="sr-only"> {seller.businessName} (opens WhatsApp)</span>
        </a>
      ) : null}
    </div>
  );
}
