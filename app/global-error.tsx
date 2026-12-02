"use client";

import NextError from "next/error";
import { useEffect } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error("[GlobalError]", error);
    try {
      if (typeof window !== "undefined" && (window as any).posthog) {
        (window as any).posthog.captureException(error);
      }
    } catch (_) {}
  }, [error]);

  return (
    <html lang="en">
      <body>
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
