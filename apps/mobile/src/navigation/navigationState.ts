export interface ErrorCopy {
  title: string;
  body: string;
  detail: string;
  retryLabel: string;
}

/**
 * Builds the honest copy shown when navigation fails. The error is surfaced
 * visibly, but only its message — never fabricated success or hidden failure.
 */
export function navigationErrorCopy(error: unknown, fallbackDetail: string): ErrorCopy {
  return {
    title: "Something went wrong",
    body: "This destination could not be loaded. Nothing was lost — returning to Home is safe.",
    detail: error instanceof Error && error.message !== "" ? error.message : fallbackDetail,
    retryLabel: "Try again",
  };
}

/** Derives a readable area label from an Expo Router context key. */
export function routeLabel(contextKey: string | undefined): string {
  if (contextKey === undefined) {
    return "this area";
  }
  const file = contextKey.split("/").pop() ?? contextKey;
  return file.replace(/\.[^.]+$/, "").replace(/[_+-]+/g, " ");
}