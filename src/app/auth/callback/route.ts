import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Supabase sends people here after they click the email confirmation link.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  // An expired or reused link. Password reset links get their own message.
  if (next === "/reset-password") {
    return NextResponse.redirect(new URL("/forgot-password?error=expired", origin));
  }
  return NextResponse.redirect(new URL("/sign-in?error=confirm", origin));
}
