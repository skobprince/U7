import { ProductGridSkeleton } from "@/components/product-card";
import { Container, Spinner } from "@/components/ui";

export default function Loading() {
  return (
    <Container className="space-y-6 py-8">
      <Spinner label="Loading products…" />
      <ProductGridSkeleton />
    </Container>
  );
}
