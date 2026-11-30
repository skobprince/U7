import Link from "next/link";
import { CATEGORIES } from "@/lib/constants";
import { CATEGORY_TINTS, CategoryIcon } from "./category-icon";

export function CategoryGrid() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {CATEGORIES.map((category) => (
        <li key={category.slug}>
          <Link
            href={`/products?category=${category.slug}`}
            className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-white p-4 transition-shadow hover:shadow-md"
          >
            <span
              className={`flex size-12 items-center justify-center rounded-xl text-2xl ${CATEGORY_TINTS[category.slug]}`}
            >
              <CategoryIcon slug={category.slug} />
            </span>
            <span>
              <span className="block text-sm font-semibold leading-snug">{category.name}</span>
              <span className="mt-1 block text-xs text-muted">{category.description}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
