"use client";

import { useEffect } from "react";
import { AlertIcon } from "@/components/icons";
import { buttonStyles, ButtonLink, Container, EmptyState } from "@/components/ui";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container className="py-16">
      <EmptyState
        icon={<AlertIcon />}
        title="Something went wrong"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={reset} className={buttonStyles.primary}>
              Try again
            </button>
            <ButtonLink href="/" variant="secondary">
              Go to the home page
            </ButtonLink>
          </div>
        }
      >
        We could not load this page. Check your internet connection and try again.
        {error.digest ? <span className="mt-2 block text-xs">Error code: {error.digest}</span> : null}
      </EmptyState>
    </Container>
  );
}
