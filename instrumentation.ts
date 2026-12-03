import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context
) => {
  console.error("[Server Request Error]", {
    path: request.path,
    method: request.method,
    error: err instanceof Error ? err.message : String(err),
    digest: (err as { digest?: string })?.digest,
    routerKind: context.routerKind,
    routePath: context.routePath,
  });
};
