import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { Container, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return (
    <Container className="py-8">
      <PageHeader title="Your cart" />
      <CartView />
    </Container>
  );
}
