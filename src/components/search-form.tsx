import { SearchIcon } from "./icons";
import { cn } from "./ui";

/**
 * Product search. A plain GET form to /products, so it works even before
 * JavaScript loads (useful on slow mobile connections).
 */
export function SearchForm({
  defaultValue,
  category,
  className,
  size = "md",
  id = "search",
}: {
  defaultValue?: string;
  category?: string;
  className?: string;
  size?: "md" | "lg";
  id?: string;
}) {
  return (
    <form action="/products" method="get" role="search" className={cn("flex w-full", className)}>
      <label htmlFor={id} className="sr-only">
        Search products
      </label>
      {category ? <input type="hidden" name="category" value={category} /> : null}
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Search for kente, phones, shea butter…"
        autoComplete="off"
        enterKeyHint="search"
        className={cn(
          "min-w-0 flex-1 rounded-l-xl border border-r-0 border-line bg-white px-4 text-ink placeholder:text-muted/80",
          size === "lg" ? "h-13 text-base" : "h-11 text-sm",
        )}
      />
      <button
        type="submit"
        className={cn(
          "flex items-center gap-2 rounded-r-xl bg-gold-400 px-4 font-semibold text-ink hover:bg-gold-300",
          size === "lg" ? "h-13" : "h-11",
        )}
      >
        <SearchIcon className="text-lg" />
        <span className="hidden sm:inline">Search</span>
        <span className="sr-only sm:hidden">Search</span>
      </button>
    </form>
  );
}
