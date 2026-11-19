"use client";

import NextError from "next/error";
import { useEffect } from "react";
import posthog from "posthog-js";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error("[GlobalError]", error);
    if (typeof window !== "undefined" && (posthog as unknown as { __loaded?: boolean }).__loaded) {
      posthog.captureException(error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body>
        {/* NextError is the default Next.js error page component. */}
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
