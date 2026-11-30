"use client";

import { useState } from "react";
import type { CategorySlug } from "@/lib/types";
import { ProductImage } from "./product-image";
import { cn } from "./ui";

export function ProductGallery({
  images,
  name,
  categorySlug,
}: {
  images: string[];
  name: string;
  categorySlug: CategorySlug;
}) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0];

  return (
    <div className="space-y-3">
      <ProductImage
        src={current}
        alt={images.length > 1 ? `${name}, photo ${active + 1} of ${images.length}` : name}
        categorySlug={categorySlug}
        sizes="(min-width: 1024px) 50vw, 100vw"
        priority
        className="rounded-2xl border border-line"
      />
      {images.length > 1 ? (
        <ul className="flex gap-2" aria-label="Choose a photo">
          {images.map((src, index) => (
            <li key={src}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show photo ${index + 1}`}
                aria-pressed={index === active}
                className={cn(
                  "block size-16 overflow-hidden rounded-xl border-2 sm:size-20",
                  index === active ? "border-brand-700" : "border-transparent",
                )}
              >
                <ProductImage src={src} alt="" categorySlug={categorySlug} sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
