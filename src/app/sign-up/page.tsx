import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/forms/auth-form";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container } from "@/components/ui";
import { getViewer, safeNextPath } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Create your U7 account" };

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Signing in" />;

  const params = await searchParams;
  const next = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  if (await getViewer()) redirect(next);

  return (
    <Container className="flex justify-center py-10">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold">Create your U7 account</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Track your orders, or start selling to customers across Ghana.</p>
        <AuthForm mode="sign-up" next={next} />
      </Card>
    </Container>
  );
}
