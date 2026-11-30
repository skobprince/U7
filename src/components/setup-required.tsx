import { ButtonLink, Container, EmptyState } from "./ui";
import { InfoIcon } from "./icons";

/** Shown on account, seller and admin pages when Supabase is not connected. */
export function SetupRequired({ feature }: { feature: string }) {
  return (
    <Container className="py-16">
      <EmptyState
        icon={<InfoIcon />}
        title={`${feature} needs a database`}
        action={<ButtonLink href="/products">Browse sample products</ButtonLink>}
      >
        U7 is running in demo mode. Add your Supabase URL and publishable key to{" "}
        <code className="rounded bg-canvas px-1">.env.local</code> and run the database migrations to
        turn on accounts, seller tools and admin review. The README explains each step.
      </EmptyState>
    </Container>
  );
}
