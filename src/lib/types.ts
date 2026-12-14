// Shared domain types for U7. Database rows are mapped into these shapes
// in src/lib/data so the UI never depends on raw column names.

export type CategorySlug =
  | "clothing-shoes-bags"
  | "appliances"
  | "phones-electronics"
  | "books-school-supplies"
  | "beauty-personal-care"
  | "food-groceries";

export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type DeliveryPreference = "delivery" | "pickup";
/** "in_app" = paid on U7 and held in escrow. The others are from before escrow. */
export type PaymentMethod = "in_app" | "mobile_money" | "cash_on_delivery" | "pay_on_pickup";
export type EscrowStatus =
  | "unpaid"
  | "held"
  | "disputed"
  | "released"
  | "refund_pending"
  | "refunding"
  | "refunded"
  | "cancelled";
export type Courier = "own_rider" | "yango" | "bolt" | "stc" | "vip" | "ghana_post" | "other" | "pickup";
export type OrderEventKind =
  | "paid"
  | "confirmed"
  | "packed"
  | "sent"
  | "update"
  | "delivered"
  | "received"
  | "released"
  | "problem"
  | "refund_started"
  | "refunded"
  | "cancelled"
  | "code_wrong"
  | "code_locked"
  | "refund_completed"
  | "refund_failed"
  | "seller_refund"
  | "return_requested"
  | "return_sent"
  | "return_received"
  | "return_problem";
export type ReturnStatus = "awaiting_shipment" | "shipped" | "received" | "problem";
export type ReturnCourier = "in_person" | "own_rider" | "yango" | "bolt" | "stc" | "vip" | "ghana_post" | "other";
export type OrderEvent = { id: string; kind: OrderEventKind; note: string | null; createdAt: string };
export type PayoutStatus = "not_due" | "pending" | "waiting_for_account" | "processing" | "paid" | "failed";
export type OrderStatus = "new" | "confirmed" | "completed" | "cancelled";
export type UserRole = "customer" | "seller" | "admin";

export type Category = {
  slug: CategorySlug;
  name: string;
  description: string;
};

export type Seller = {
  id: string;
  businessName: string;
  description: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  region: string;
  city: string;
  area: string | null;
  verificationStatus: VerificationStatus;
  /** Registered for VAT with the Ghana Revenue Authority: prices include 20% VAT. */
  vatRegistered: boolean;
  vatNumber: string | null;
  verificationNote: string | null;
  createdAt: string;
};

/** The seller details shown next to a product. */
export type SellerSummary = Pick<
  Seller,
  "id" | "businessName" | "phone" | "whatsapp" | "region" | "city" | "area" | "verificationStatus" | "vatRegistered"
>;

export type Product = {
  id: string;
  sellerId: string;
  name: string;
  description: string;
  price: number;
  categorySlug: CategorySlug;
  images: string[];
  stockStatus: StockStatus;
  offersDelivery: boolean;
  deliveryFee: number | null;
  deliveryAreas: string | null;
  deliveryTime: string | null;
  offersPickup: boolean;
  pickupLocation: string | null;
  /** Sizes the customer chooses from (empty = no size choice). */
  sizes: string[];
  /** Colours the customer chooses from (empty = no colour choice). */
  colours: string[];
  isFeatured: boolean;
  isHidden: boolean;
  hiddenReason: string | null;
  createdAt: string;
};

export type ProductWithSeller = Product & { seller: SellerSummary };

export type OrderItem = {
  productId: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  size: string | null;
  colour: string | null;
};

export type Order = {
  id: string;
  reference: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string | null;
  customerName: string;
  customerPhone: string;
  deliveryLocation: string;
  deliveryPreference: DeliveryPreference;
  paymentMethod: PaymentMethod;
  notes: string | null;
  subtotal: number;
  deliveryFee: number | null;
  total: number;
  status: OrderStatus;
  createdAt: string;
  items: OrderItem[];
  escrowStatus: EscrowStatus;
  feeAmount: number | null;
  payoutAmount: number | null;
  payoutStatus: PayoutStatus;
  payoutError: string | null;
  paidAt: string | null;
  deliveredAt: string | null;
  releasedAt: string | null;
  refundedAt: string | null;
  refundError: string | null;
  /** Paystack's result for a refund: requested, then processed or failed. */
  refundStatus: "requested" | "processed" | "failed" | null;
  refundCompletedAt: string | null;
  refundReference: string | null;
  /** Returns (item sent back before a refund) */
  returnStatus: ReturnStatus | null;
  returnAddress: string | null;
  returnInstructions: string | null;
  returnRequestedAt: string | null;
  returnShippedAt: string | null;
  returnReceivedAt: string | null;
  returnCourier: ReturnCourier | null;
  returnTracking: string | null;
  returnNote: string | null;
  returnPhoto: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
  resolutionNote: string | null;
  /** VAT snapshot taken when the order was placed (VAT-inclusive total). */
  vatRegistered: boolean;
  vatNumber: string | null;
  vatAmount: number | null;
  /** Tracking */
  packedAt: string | null;
  sentAt: string | null;
  receivedAt: string | null;
  courier: Courier | null;
  courierName: string | null;
  courierPhone: string | null;
  trackingNumber: string | null;
  pickupPoint: string | null;
  expectedDelivery: string | null;
  parcelPhoto: string | null;
};

/** What the customer sees right after placing an order (one per seller). */
export type PlacedOrder = {
  reference: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  subtotal: number;
  deliveryFee: number | null;
  total: number;
};

export type ProductSort = "newest" | "price_asc" | "price_desc";

export type ProductFilters = {
  query?: string;
  category?: CategorySlug;
  region?: string;
  verifiedOnly?: boolean;
  sort?: ProductSort;
};

export type SellerDocumentType = "business_registration" | "tin_certificate" | "owner_id" | "other";

export type SellerDocument = {
  id: string;
  sellerId: string;
  docType: SellerDocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  /** Short-lived signed link for viewing. Null if it could not be created. */
  url: string | null;
};
