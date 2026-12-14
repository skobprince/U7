import type { Metadata } from "next";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, Notice } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Password reset" />;
  const params = await searchParams;

  return (
    <Container className="flex justify-center py-10">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold">Forgot your password?</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Enter the email you use on U7. We will send you a link to choose a new password.
        </p>
        {params.error === "expired" ? (
          <Notice tone="error" className="mb-4">
            That reset link has expired or was already used. Ask for a new one below, and open it in the same
            browser.
          </Notice>
        ) : null}
        <ForgotPasswordForm />
      </Card>
    </Container>
  );
}
