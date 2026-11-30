import { SearchIcon } from "@/components/icons";
import { ButtonLink, Container, EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-16">
      <EmptyState
        icon={<SearchIcon />}
        title="Page not found"
        action={<ButtonLink href="/products">Browse products</ButtonLink>}
      >
        This page does not exist, or the product is no longer available.
      </EmptyState>
    </Container>
  );
}
