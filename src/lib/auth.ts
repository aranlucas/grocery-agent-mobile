type HeaderTransport = {
  readonly headers: Record<string, string>;
  setHeaders(headers: Record<string, string | null | undefined>): void;
};

type AuthenticatedRunOptions<TResult> = {
  transport: HeaderTransport;
  getToken: () => Promise<string | null>;
  /** Null when no store is connected. */
  getShoppingToken: () => Promise<string | null>;
  userId: string | null | undefined;
  signal?: AbortSignal;
  run: () => Promise<TResult>;
};

export async function runAuthenticated<TResult>({
  transport,
  getToken,
  getShoppingToken,
  userId,
  signal,
  run,
}: AuthenticatedRunOptions<TResult>): Promise<TResult> {
  assertNotAborted(signal);
  if (!userId) throw new Error("Your session has expired. Please sign in again.");
  let token: string | null = null;
  try {
    token = await getToken();
  } catch {
    throw new Error("You appear to be offline. Check your connection and try again.");
  }
  assertNotAborted(signal);
  if (!token) throw new Error("We could not refresh your session. Please sign in again.");

  // The last store token may have expired while the app was idle. Chat works without one.
  const shoppingToken = await getShoppingToken().catch(() => null);
  assertNotAborted(signal);

  transport.setHeaders({
    ...transport.headers,
    "X-Kroger-Access-Token": shoppingToken,
    Authorization: `Bearer ${token}`,
  });

  return run();
}

function assertNotAborted(signal?: AbortSignal) {
  if (!signal?.aborted) return;
  const error = new Error("Operation cancelled.");
  error.name = "AbortError";
  throw error;
}

export function readableError(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
