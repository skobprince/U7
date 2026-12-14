import type { Metadata } from "next";
import Link from "next/link";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, Notice } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

// Reached from the reset email (via /auth/callback, which signs the person in)
// or from "Change password" on the account page.
export default async function ResetPasswordPage() {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Password reset" />;
  const viewer = await getViewer();

  return (
    <Container className="flex justify-center py-10">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        {viewer ? (
          <>
            <p className="mb-6 mt-1 text-sm text-muted">For {viewer.email}</p>
            <ResetPasswordForm />
          </>
        ) : (
          <div className="mt-4 space-y-3">
            <Notice tone="error">Your reset link has expired, or it was opened in a different browser.</Notice>
            <Link href="/forgot-password" className="text-sm font-semibold text-brand-700 underline">
              Ask for a new reset link
            </Link>
          </div>
        )}
      </Card>
    </Container>
  );
}
