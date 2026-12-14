import type {
  Category,
  CategorySlug,
  DeliveryPreference,
  EscrowStatus,
  OrderStatus,
  PaymentMethod,
  Courier,
  OrderEventKind,
  ReturnCourier,
  PayoutStatus,
  SellerDocumentType,
  StockStatus,
  VerificationStatus,
} from "./types";

export const SITE_NAME = "U7";
export const SITE_TAGLINE = "Shop from trusted Ghanaian businesses";
export const SUPPORT_PHONE = "+233 30 000 0000";
export const SUPPORT_EMAIL = "help@u7.example";

export const CATEGORIES: Category[] = [
  {
    slug: "clothing-shoes-bags",
    name: "Clothing, shoes and bags",
    description: "Kente, ankara, sneakers, sandals and bags",
  },
  {
    slug: "appliances",
    name: "Appliances",
    description: "Fridges, blenders, fans and kitchen items",
  },
  {
    slug: "phones-electronics",
    name: "Phones and electronics",
    description: "Phones, laptops, chargers and speakers",
  },
  {
    slug: "books-school-supplies",
    name: "Books and school supplies",
    description: "Textbooks, exercise books and school bags",
  },
  {
    slug: "beauty-personal-care",
    name: "Beauty and personal care",
    description: "Shea butter, black soap, hair and skin care",
  },
  {
    slug: "food-groceries",
    name: "Food and groceries",
    description: "Shito, gari, spices and local favourites",
  },
];

export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug);

export function getCategory(slug: string | null | undefined): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

export function isCategorySlug(value: unknown): value is CategorySlug {
  return typeof value === "string" && (CATEGORY_SLUGS as string[]).includes(value);
}

export const GHANA_REGIONS = [
  "Ahafo",
  "Ashanti",
  "Bono",
  "Bono East",
  "Central",
  "Eastern",
  "Greater Accra",
  "North East",
  "Northern",
  "Oti",
  "Savannah",
  "Upper East",
  "Upper West",
  "Volta",
  "Western",
  "Western North",
] as const;

export const STOCK_LABELS: Record<StockStatus, string> = {
  in_stock: "In stock",
  low_stock: "Only a few left",
  out_of_stock: "Out of stock",
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  verified: "Verified seller",
  pending: "Verification pending",
  unverified: "Not yet verified",
  rejected: "Not verified",
};

export const DELIVERY_PREFERENCE_LABELS: Record<DeliveryPreference, string> = {
  delivery: "Deliver to me",
  pickup: "I will pick it up",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  in_app: "Paid on U7",
  mobile_money: "Mobile Money (paid to seller)",
  cash_on_delivery: "Cash on delivery",
  pay_on_pickup: "Pay at pickup",
};

/** The safety message shown on product, cart and checkout pages. */
export const PAYMENT_SAFETY_MESSAGE =
  "Always pay inside U7. Your money is held safely until you receive your order. Never pay a seller directly or send money to anyone claiming to be from U7.";

export const ESCROW_STATUS_LABELS: Record<EscrowStatus, string> = {
  unpaid: "Not paid",
  held: "Paid. U7 is holding the money",
  disputed: "Problem reported. U7 is reviewing",
  released: "Money released to seller",
  refund_pending: "Refund on the way",
  refunding: "Refund on the way",
  refunded: "Refund sent",
  cancelled: "Cancelled (not paid)",
};

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  not_due: "Not due yet",
  pending: "Payout being prepared",
  waiting_for_account: "Add your payout details to get paid",
  processing: "Payout sent",
  paid: "Paid to you",
  failed: "Payout failed. U7 will retry",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "New",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const MAX_PRODUCT_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_CART_QUANTITY = 20;
export const PRODUCT_IMAGE_BUCKET = "product-images";

export const SELLER_DOCUMENT_BUCKET = "seller-documents";
export const MAX_SELLER_DOCUMENTS = 10;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_MIME_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const SELLER_DOCUMENT_LABELS: Record<SellerDocumentType, string> = {
  business_registration: "Business registration certificate",
  tin_certificate: "TIN certificate",
  owner_id: "Owner's Ghana Card or ID",
  other: "Other document",
};

export const SELLER_DOCUMENT_HELP: Record<SellerDocumentType, string> = {
  business_registration: "From the Office of the Registrar of Companies (ORC), e.g. Certificate of Registration or Incorporation",
  tin_certificate: "Your Taxpayer Identification Number certificate from GRA",
  owner_id: "Ghana Card, passport or voter ID of the business owner",
  other: "For example a trading licence or FDA permit",
};

export const PARCEL_PHOTO_BUCKET = "parcel-photos";

export const COURIER_LABELS: Record<Courier, string> = {
  own_rider: "Seller's own rider",
  yango: "Yango Delivery",
  bolt: "Bolt Send",
  stc: "STC bus parcel",
  vip: "VIP bus parcel",
  ghana_post: "Ghana Post",
  other: "Other courier",
  pickup: "Ready for pickup",
};

/** Couriers that hand over at a station or office, where the buyer collects. */
export const STATION_COURIERS: Courier[] = ["stc", "vip", "ghana_post"];

export const ORDER_EVENT_LABELS: Record<OrderEventKind, string> = {
  paid: "Paid. U7 is holding the money",
  confirmed: "Seller confirmed the order",
  packed: "Packed and getting ready to send",
  sent: "Sent",
  update: "Update from the seller",
  delivered: "Delivered (delivery code confirmed)",
  received: "You confirmed you received it",
  released: "Money released to the seller",
  problem: "Problem reported",
  refund_started: "Refund started",
  refunded: "Refunded",
  cancelled: "Cancelled",
  code_wrong: "Wrong delivery code entered",
  code_locked: "Delivery code locked",
  refund_completed: "Refund completed. The money is back with the buyer",
  refund_failed: "Refund failed at Paystack",
  seller_refund: "The seller agreed to refund you",
  return_requested: "The seller asked for the item back",
  return_sent: "The buyer sent the item back",
  return_received: "The seller received the returned item",
  return_problem: "The seller reported a problem with the return",
};

export const RETURN_COURIER_LABELS: Record<ReturnCourier, string> = {
  in_person: "Dropped off in person",
  own_rider: "Rider (dispatch)",
  yango: "Yango Delivery",
  bolt: "Bolt Send",
  stc: "STC bus parcel",
  vip: "VIP bus parcel",
  ghana_post: "Ghana Post",
  other: "Other courier",
};

/** Days before a stuck return shows up for admins. */
export const RETURN_OVERDUE_DAYS = 7;
