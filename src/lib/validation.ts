// Form validation shared by the browser and the server.
// Each validator returns either clean data or a map of friendly error messages.
import { VAT_NUMBER_PATTERN, normalizeVatNumber } from "./vat";
import {
  GHANA_REGIONS,
  MAX_PRODUCT_IMAGES,
  isCategorySlug,
} from "./constants";
import type {
  CategorySlug,
  DeliveryPreference,
  StockStatus,
} from "./types";

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;
export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: FieldErrors<Extract<keyof T, string>> };

type Input = Record<string, FormDataEntryValue | null | undefined>;

export function formToObject(formData: FormData): Input {
  const out: Input = {};
  for (const key of new Set(formData.keys())) out[key] = formData.get(key);
  return out;
}

const text = (value: FormDataEntryValue | null | undefined) =>
  typeof value === "string" ? value.trim() : "";

const optionalText = (value: FormDataEntryValue | null | undefined) => text(value) || null;

const GHANA_PHONE = /^(\+?233|0)[2-5]\d{8}$/;

export function normalizePhone(value: string): string {
  return value.replace(/[\s-]/g, "");
}

export function isValidGhanaPhone(value: string): boolean {
  return GHANA_PHONE.test(normalizePhone(value));
}

const PHONE_MESSAGE = "Enter a Ghana phone number, for example 024 123 4567.";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------
export type CheckoutData = {
  customerName: string;
  customerPhone: string;
  deliveryLocation: string;
  deliveryPreference: DeliveryPreference;
  notes: string | null;
};

export function validateCheckout(input: Input): ValidationResult<CheckoutData> {
  const errors: FieldErrors<keyof CheckoutData> = {};
  const customerName = text(input.customerName);
  const customerPhone = normalizePhone(text(input.customerPhone));
  const deliveryLocation = text(input.deliveryLocation);
  const deliveryPreference = text(input.deliveryPreference) as DeliveryPreference;
  const notes = optionalText(input.notes);

  if (customerName.length < 2) errors.customerName = "Enter your full name.";
  else if (customerName.length > 120) errors.customerName = "Name is too long.";

  if (!customerPhone) errors.customerPhone = "Enter your phone number so the seller can call you.";
  else if (!GHANA_PHONE.test(customerPhone)) errors.customerPhone = PHONE_MESSAGE;

  if (deliveryPreference !== "delivery" && deliveryPreference !== "pickup") {
    errors.deliveryPreference = "Choose delivery or pickup.";
  }

  if (deliveryLocation.length < 3) {
    errors.deliveryLocation =
      deliveryPreference === "pickup"
        ? "Tell the seller which town you are in."
        : "Enter your delivery address or a nearby landmark.";
  } else if (deliveryLocation.length > 200) {
    errors.deliveryLocation = "Location is too long (200 characters at most).";
  }

  if (notes && notes.length > 500) errors.notes = "Notes must be 500 characters or fewer.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: { customerName, customerPhone, deliveryLocation, deliveryPreference, notes },
  };
}

// ---------------------------------------------------------------------------
// Seller profile
// ---------------------------------------------------------------------------
export type SellerProfileData = {
  businessName: string;
  description: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  region: string;
  city: string;
  area: string | null;
  vatRegistered: boolean;
  vatNumber: string | null;
};

export function validateSellerProfile(input: Input): ValidationResult<SellerProfileData> {
  const errors: FieldErrors<keyof SellerProfileData> = {};
  const businessName = text(input.businessName);
  const description = text(input.description);
  const phone = normalizePhone(text(input.phone));
  const whatsappRaw = normalizePhone(text(input.whatsapp));
  const email = optionalText(input.email);
  const region = text(input.region);
  const city = text(input.city);
  const area = optionalText(input.area);
  const vatRegistered = input.vatRegistered === "on" || input.vatRegistered === "true";
  const vatNumber = normalizeVatNumber(text(input.vatNumber));

  if (businessName.length < 2) errors.businessName = "Enter your business name.";
  else if (businessName.length > 80) errors.businessName = "Business name is too long (80 characters at most).";

  if (description.length > 1000) errors.description = "Description is too long (1,000 characters at most).";

  if (!phone) errors.phone = "Enter a phone number customers can call.";
  else if (!GHANA_PHONE.test(phone)) errors.phone = PHONE_MESSAGE;

  if (whatsappRaw && !GHANA_PHONE.test(whatsappRaw)) errors.whatsapp = PHONE_MESSAGE;

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";

  if (!(GHANA_REGIONS as readonly string[]).includes(region)) errors.region = "Choose your region.";

  if (city.length < 2) errors.city = "Enter your town or city.";
  else if (city.length > 60) errors.city = "Town or city is too long.";

  if (area && area.length > 120) errors.area = "Area is too long (120 characters at most).";

  if (vatRegistered && !vatNumber) errors.vatNumber = "Enter your VAT number (your TIN) from the Ghana Revenue Authority.";
  else if (vatRegistered && !VAT_NUMBER_PATTERN.test(vatNumber)) {
    errors.vatNumber = "Enter a valid VAT number, for example C0012345678 or GHA-123456789-0.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      businessName,
      description,
      phone,
      whatsapp: whatsappRaw || null,
      email,
      region,
      city,
      area,
      vatRegistered,
      vatNumber: vatRegistered ? vatNumber : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Product listing
// ---------------------------------------------------------------------------
export type ProductFormData = {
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
  sizes: string[];
  colours: string[];
};

export const MAX_OPTIONS = 30;
export const MAX_OPTION_LENGTH = 30;

/**
 * Turns "S, M, L" (commas or new lines) into ["S", "M", "L"]: trims spaces,
 * drops empty entries and repeats (ignoring capital letters).
 * Returns null if there are too many options or one is too long.
 */
export function parseOptionList(value: string): string[] | null {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of value.split(/[,\n]/)) {
    const option = raw.replace(/\s+/g, " ").trim();
    if (!option) continue;
    if (option.length > MAX_OPTION_LENGTH) return null;
    const key = option.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(option);
  }
  return list.length > MAX_OPTIONS ? null : list;
}

const STOCK_STATUSES: StockStatus[] = ["in_stock", "low_stock", "out_of_stock"];

function parseMoney(value: string): number | null {
  const cleaned = value.replace(/[,\s]/g, "").replace(/^GH₵|^GHS/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function parseImages(value: FormDataEntryValue | null | undefined): string[] | null {
  const raw = text(value);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) return parsed;
  } catch {
    // fall through
  }
  return null;
}

/**
 * @param allowedImagePrefix Photo URLs must start with this (the seller's own
 *   folder in Supabase Storage). Stops listings pointing at other websites.
 */
export function validateProduct(
  input: Input,
  allowedImagePrefix: string,
): ValidationResult<ProductFormData> {
  const errors: FieldErrors<keyof ProductFormData> = {};
  const name = text(input.name);
  const description = text(input.description);
  const priceRaw = text(input.price);
  const categorySlug = text(input.categorySlug);
  const stockStatus = text(input.stockStatus) as StockStatus;
  const offersDelivery = input.offersDelivery === "on" || input.offersDelivery === "true";
  const offersPickup = input.offersPickup === "on" || input.offersPickup === "true";
  const deliveryFeeRaw = text(input.deliveryFee);
  const deliveryAreas = optionalText(input.deliveryAreas);
  const deliveryTime = optionalText(input.deliveryTime);
  const pickupLocation = optionalText(input.pickupLocation);
  const images = parseImages(input.images);
  const sizes = parseOptionList(text(input.sizes));
  const colours = parseOptionList(text(input.colours));

  if (name.length < 3) errors.name = "Enter a product name (at least 3 characters).";
  else if (name.length > 120) errors.name = "Product name is too long (120 characters at most).";

  if (description.length < 10) errors.description = "Describe the product in a sentence or two.";
  else if (description.length > 3000) errors.description = "Description is too long (3,000 characters at most).";

  const price = parseMoney(priceRaw);
  if (!priceRaw) errors.price = "Enter the price in Ghana cedis.";
  else if (price === null || price <= 0) errors.price = "Enter a price such as 150 or 150.50.";
  else if (price > 1_000_000) errors.price = "Price is too high.";

  if (!isCategorySlug(categorySlug)) errors.categorySlug = "Choose a category.";

  if (!STOCK_STATUSES.includes(stockStatus)) errors.stockStatus = "Choose a stock status.";

  if (images === null) errors.images = "Photos could not be read. Please upload them again.";
  else if (images.length > MAX_PRODUCT_IMAGES) errors.images = `Add up to ${MAX_PRODUCT_IMAGES} photos.`;
  else if (images.some((url) => !url.startsWith(allowedImagePrefix))) {
    errors.images = "Photos must be uploaded with the form.";
  }

  if (!offersDelivery && !offersPickup) {
    errors.offersDelivery = "Choose delivery, pickup or both.";
  }

  let deliveryFee: number | null = null;
  if (offersDelivery && !deliveryFeeRaw) {
    errors.deliveryFee = "Enter your delivery fee (0 for free delivery). Customers pay it upfront on U7.";
  } else if (offersDelivery) {
    deliveryFee = parseMoney(deliveryFeeRaw);
    if (deliveryFee === null) errors.deliveryFee = "Enter a fee such as 30, or 0 for free delivery.";
    else if (deliveryFee > 10_000) errors.deliveryFee = "Delivery fee is too high.";
  }
  if (offersDelivery && !deliveryAreas) {
    errors.deliveryAreas = "Say where you deliver, for example \"Accra and Tema\".";
  }
  if (deliveryAreas && deliveryAreas.length > 200) errors.deliveryAreas = "Too long (200 characters at most).";
  if (deliveryTime && deliveryTime.length > 100) errors.deliveryTime = "Too long (100 characters at most).";

  if (offersPickup && !pickupLocation) {
    errors.pickupLocation = "Say where customers can pick up the item.";
  }
  if (pickupLocation && pickupLocation.length > 200) errors.pickupLocation = "Too long (200 characters at most).";

  const optionError = `Use up to ${MAX_OPTIONS} options of up to ${MAX_OPTION_LENGTH} characters, separated by commas.`;
  if (sizes === null) errors.sizes = optionError;
  if (colours === null) errors.colours = optionError;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      description,
      price: price!,
      categorySlug: categorySlug as CategorySlug,
      images: images!,
      stockStatus,
      offersDelivery,
      deliveryFee: offersDelivery ? deliveryFee : null,
      deliveryAreas: offersDelivery ? deliveryAreas : null,
      deliveryTime: offersDelivery ? deliveryTime : null,
      offersPickup,
      pickupLocation: offersPickup ? pickupLocation : null,
      sizes: sizes!,
      colours: colours!,
    },
  };
}
