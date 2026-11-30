/** The U7 wordmark. */
export function Logo({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden
        className="flex size-9 items-center justify-center rounded-xl bg-gold-400 text-lg font-black tracking-tight text-brand-900"
      >
        U7
      </span>
      <span className={tone === "light" ? "text-white" : "text-ink"}>
        <span className="block text-lg font-extrabold leading-none tracking-tight">U7</span>
        <span className={`hidden text-[11px] leading-tight lg:block ${tone === "light" ? "text-white/75" : "text-muted"}`}>
          Ghana&apos;s local marketplace
        </span>
      </span>
    </span>
  );
}
