import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, PageHeader } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Add a listing" };

export default async function NewProductPage() {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Seller tools" />;
  const viewer = await requireViewer("/seller/products/new");
  if (!viewer.seller) redirect("/seller/profile");
  const s = viewer.seller;

  return (
    <Container className="max-w-3xl py-8">
      <PageHeader title="Add a listing" description="Clear photos and honest details help you sell faster." />
      <p className="mb-4 text-sm">
        <Link href="/seller" className="text-brand-700 underline">
          Back to dashboard
        </Link>
      </p>
      <Card>
        <ProductForm
          product={null}
          userId={viewer.userId}
          defaultPickupLocation={[s.area, s.city].filter(Boolean).join(", ")}
        />
      </Card>
    </Container>
  );
}
