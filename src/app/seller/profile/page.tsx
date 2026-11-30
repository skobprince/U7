import type { Metadata } from "next";
import Link from "next/link";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, Notice, PageHeader } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { formatPhone } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SellerProfileForm } from "./seller-profile-form";

export const metadata: Metadata = { title: "Seller profile" };

export default async function SellerProfilePage() {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Seller tools" />;
  const viewer = await requireViewer("/seller/profile");

  return (
    <Container className="max-w-3xl py-8">
      <PageHeader
        title={viewer.seller ? "Edit seller profile" : "Set up your seller profile"}
        description="Customers see these details on your products and shop page."
      />
      {viewer.seller ? (
        <p className="mb-4 text-sm">
          <Link href="/seller" className="text-brand-700 underline">
            Back to dashboard
          </Link>
        </p>
      ) : null}
      <Notice tone="info" title="About the verified badge" className="mb-6">
        U7 must review your business before a verified badge appears on your profile. After you save
        your profile, you can ask U7 to verify you from your dashboard.
      </Notice>
      <Card>
        <SellerProfileForm seller={viewer.seller} defaultPhone={viewer.phone ? formatPhone(viewer.phone) : ""} />
      </Card>
    </Container>
  );
}
