import { isSupabaseConfigured } from "@/lib/supabase/config";

/** Shown when U7 runs without a database (sample data, nothing is saved). */
export function DemoBanner() {
  if (isSupabaseConfigured()) return null;
  return (
    <div className="bg-gold-100 text-center text-xs text-ink sm:text-sm">
      <p className="mx-auto max-w-6xl px-4 py-2">
        <strong>Demo mode:</strong> you are seeing sample products. Orders are not saved and seller
        accounts are turned off until Supabase is connected.
      </p>
    </div>
  );
}
