const cedis = new Intl.NumberFormat("en-GH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats an amount as Ghana cedis, e.g. "GH₵ 1,250.00". */
export function formatCedis(amount: number): string {
  return `GH₵ ${cedis.format(amount)}`;
}

const dateFormat = new Intl.DateTimeFormat("en-GH", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** Formats a Ghana phone number for display, e.g. "024 123 4567". */
export function formatPhone(phone: string): string {
  const local = toLocalPhone(phone);
  if (/^0\d{9}$/.test(local)) {
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return phone;
}

/** "+233241234567" or "233241234567" -> "0241234567". */
export function toLocalPhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+233")) return `0${digits.slice(4)}`;
  if (digits.startsWith("233") && digits.length === 12) return `0${digits.slice(3)}`;
  return digits;
}

/** Link that opens a phone call. */
export function telLink(phone: string): string {
  return `tel:${toLocalPhone(phone)}`;
}

/** Link that opens a WhatsApp chat, with an optional pre-filled message. */
export function whatsappLink(phone: string, message?: string): string {
  const local = toLocalPhone(phone);
  const international = local.startsWith("0") ? `233${local.slice(1)}` : local.replace("+", "");
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${international}${text}`;
}

export function sellerLocation(seller: { city: string; region: string }): string {
  return seller.city === seller.region ? seller.city : `${seller.city}, ${seller.region}`;
}

/** True if the date is more than `days` days ago. */
export function isOlderThan(iso: string | null, days: number): boolean {
  return iso !== null && Date.now() - new Date(iso).getTime() > days * 24 * 60 * 60 * 1000;
}
