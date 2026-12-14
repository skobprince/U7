// Convert database rows (snake_case) into app types (camelCase).
import type {
  CategorySlug,
  Order,
  OrderItem,
  Product,
  ProductWithSeller,
  Seller,
  SellerSummary,
} from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any -- rows come from an untyped client */
type Row = Record<string, any>;

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v));
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));

// "*" (rather than a column list) keeps pages working if a newer migration
// that adds seller columns has not been run yet.
export const SELLER_SUMMARY_COLUMNS = "*";

export function toSeller(row: Row): Seller {
  return {
    id: row.id,
    businessName: row.business_name,
    description: row.description ?? "",
    phone: row.phone,
    whatsapp: row.whatsapp,
    email: row.email,
    region: row.region,
    city: row.city,
    area: row.area,
    verificationStatus: row.verification_status,
    vatRegistered: row.vat_registered ?? false,
    vatNumber: row.vat_number ?? null,
    verificationNote: row.verification_note ?? null,
    createdAt: row.created_at,
  };
}

export function toSellerSummary(row: Row): SellerSummary {
  return {
    id: row.id,
    businessName: row.business_name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    region: row.region,
    city: row.city,
    area: row.area,
    verificationStatus: row.verification_status,
    vatRegistered: row.vat_registered ?? false,
  };
}

export function toProduct(row: Row): Product {
  return {
    id: row.id,
    sellerId: row.seller_id,
    name: row.name,
    description: row.description ?? "",
    price: num(row.price),
    categorySlug: row.category_slug as CategorySlug,
    images: row.images ?? [],
    stockStatus: row.stock_status,
    offersDelivery: row.offers_delivery,
    deliveryFee: numOrNull(row.delivery_fee),
    deliveryAreas: row.delivery_areas,
    deliveryTime: row.delivery_time,
    offersPickup: row.offers_pickup,
    pickupLocation: row.pickup_location,
    sizes: row.sizes ?? [],
    colours: row.colours ?? [],
    isFeatured: row.is_featured,
    isHidden: row.is_hidden,
    hiddenReason: row.hidden_reason,
    createdAt: row.created_at,
  };
}

export function toProductWithSeller(row: Row): ProductWithSeller {
  return { ...toProduct(row), seller: toSellerSummary(row.seller) };
}

function toOrderItem(row: Row): OrderItem {
  return {
    productId: row.product_id,
    productName: row.product_name,
    unitPrice: num(row.unit_price),
    quantity: row.quantity,
    lineTotal: num(row.line_total),
    size: row.size ?? null,
    colour: row.colour ?? null,
  };
}

export const ORDER_COLUMNS =
  "*, seller:sellers(business_name, phone), items:order_items(*)";

export function toOrder(row: Row): Order {
  return {
    id: row.id,
    reference: row.reference,
    sellerId: row.seller_id,
    sellerName: row.seller?.business_name ?? "",
    sellerPhone: row.seller?.phone ?? null,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    deliveryLocation: row.delivery_location,
    deliveryPreference: row.delivery_preference,
    paymentMethod: row.payment_method,
    notes: row.notes,
    subtotal: num(row.subtotal),
    deliveryFee: numOrNull(row.delivery_fee),
    total: num(row.total),
    status: row.status,
    createdAt: row.created_at,
    items: (row.items ?? []).map(toOrderItem),
    escrowStatus: row.escrow_status ?? "unpaid",
    feeAmount: numOrNull(row.fee_amount),
    payoutAmount: numOrNull(row.payout_amount),
    payoutStatus: row.payout_status ?? "not_due",
    payoutError: row.payout_error ?? null,
    paidAt: row.paid_at ?? null,
    deliveredAt: row.delivered_at ?? null,
    releasedAt: row.released_at ?? null,
    refundedAt: row.refunded_at ?? null,
    refundError: row.refund_error ?? null,
    refundStatus: row.refund_status ?? null,
    refundCompletedAt: row.refund_completed_at ?? null,
    refundReference: row.refund_reference ?? null,
    returnStatus: row.return_status ?? null,
    returnAddress: row.return_address ?? null,
    returnInstructions: row.return_instructions ?? null,
    returnRequestedAt: row.return_requested_at ?? null,
    returnShippedAt: row.return_shipped_at ?? null,
    returnReceivedAt: row.return_received_at ?? null,
    returnCourier: row.return_courier ?? null,
    returnTracking: row.return_tracking ?? null,
    returnNote: row.return_note ?? null,
    returnPhoto: row.return_photo ?? null,
    disputedAt: row.disputed_at ?? null,
    disputeReason: row.dispute_reason ?? null,
    resolutionNote: row.resolution_note ?? null,
    vatRegistered: row.vat_registered ?? false,
    vatNumber: row.vat_number ?? null,
    vatAmount: numOrNull(row.vat_amount),
    packedAt: row.packed_at ?? null,
    sentAt: row.sent_at ?? null,
    receivedAt: row.received_at ?? null,
    courier: row.courier ?? null,
    courierName: row.courier_name ?? null,
    courierPhone: row.courier_phone ?? null,
    trackingNumber: row.tracking_number ?? null,
    pickupPoint: row.pickup_point ?? null,
    expectedDelivery: row.expected_delivery ?? null,
    parcelPhoto: row.parcel_photo ?? null,
  };
}
