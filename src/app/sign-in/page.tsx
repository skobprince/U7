import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/forms/auth-form";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container } from "@/components/ui";
import { getViewer, safeNextPath } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Signing in" />;

  const params = await searchParams;
  const next = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  if (await getViewer()) redirect(next);

  return (
    <Container className="flex justify-center py-10">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Sign in to see your orders or manage your shop.</p>
        {params.error === "confirm" ? (
          <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">
            That confirmation link is invalid or has expired. Please sign in or create your account again.
          </p>
        ) : null}
        <AuthForm mode="sign-in" next={next} />
      </Card>
    </Container>
  );
}
