import { Container, Spinner } from "@/components/ui";

export default function Loading() {
  return (
    <Container className="py-16">
      <Spinner label="Loading…" />
    </Container>
  );
}
