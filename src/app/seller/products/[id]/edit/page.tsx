import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, PageHeader } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getMySellerProduct } from "@/lib/data/account";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { UUID_PATTERN } from "@/lib/validation";
import { ProductForm } from "../../product-form";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditProductPage({ params }: PageProps<"/seller/products/[id]/edit">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Seller tools" />;
  const { id } = await params;
  const viewer = await requireViewer(`/seller/products/${id}/edit`);
  if (!viewer.seller) redirect("/seller/profile");
  if (!UUID_PATTERN.test(id)) notFound();

  const product = await getMySellerProduct(viewer.seller.id, id);
  if (!product) notFound();

  return (
    <Container className="max-w-3xl py-8">
      <PageHeader title="Edit listing" description={product.name} />
      <p className="mb-4 text-sm">
        <Link href="/seller" className="text-brand-700 underline">
          Back to dashboard
        </Link>
      </p>
      <Card>
        <ProductForm product={product} userId={viewer.userId} defaultPickupLocation="" />
      </Card>
    </Container>
  );
}
