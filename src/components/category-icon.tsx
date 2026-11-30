import type { CategorySlug } from "@/lib/types";
import { BookIcon, BowlIcon, FridgeIcon, ShirtIcon, SmartphoneIcon, SparkleIcon } from "./icons";

const ICONS: Record<CategorySlug, typeof ShirtIcon> = {
  "clothing-shoes-bags": ShirtIcon,
  appliances: FridgeIcon,
  "phones-electronics": SmartphoneIcon,
  "books-school-supplies": BookIcon,
  "beauty-personal-care": SparkleIcon,
  "food-groceries": BowlIcon,
};

/** Soft background colours used for category tiles and photo placeholders. */
export const CATEGORY_TINTS: Record<CategorySlug, string> = {
  "clothing-shoes-bags": "bg-amber-50 text-amber-700",
  appliances: "bg-sky-50 text-sky-700",
  "phones-electronics": "bg-indigo-50 text-indigo-700",
  "books-school-supplies": "bg-rose-50 text-rose-700",
  "beauty-personal-care": "bg-fuchsia-50 text-fuchsia-700",
  "food-groceries": "bg-lime-50 text-lime-700",
};

export function CategoryIcon({ slug, className }: { slug: CategorySlug; className?: string }) {
  const IconComponent = ICONS[slug] ?? ShirtIcon;
  return <IconComponent className={className} />;
}
