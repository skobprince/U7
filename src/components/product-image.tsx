import Image from "next/image";
import type { CategorySlug } from "@/lib/types";
import { CATEGORY_TINTS, CategoryIcon } from "./category-icon";
import { cn } from "./ui";

/**
 * A product photo, or a friendly placeholder when the seller has not added one.
 * Always square so product grids line up.
 */
export function ProductImage({
  src,
  alt,
  categorySlug,
  sizes = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw",
  priority = false,
  className,
}: {
  src: string | null | undefined;
  alt: string;
  categorySlug: CategorySlug;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (src) {
    return (
      <div className={cn("relative aspect-square overflow-hidden bg-canvas", className)}>
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex aspect-square flex-col items-center justify-center gap-2",
        CATEGORY_TINTS[categorySlug],
        className,
      )}
      role="img"
      aria-label={`${alt} (no photo yet)`}
    >
      <CategoryIcon slug={categorySlug} className="size-1/3 opacity-80" />
      <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-medium text-muted">
        No photo yet
      </span>
    </div>
  );
}
