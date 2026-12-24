import {
  Client,
  ProtocolError,
  ProtocolErrorCode,
  SdkError,
  SdkErrorCode,
  SdkHttpError,
  StreamableHTTPClientTransport,
  UnauthorizedError,
} from "@modelcontextprotocol/client";
import { z } from "zod";

export type GroceryErrorKind =
  | "connect"
  | "offline"
  | "not_found"
  | "invalid"
  | "stale"
  | "failed"
  | "unavailable";

/** A failure in words for the shopper. Tool errors are written for a model, so never shown. */
export class GroceryError extends Error {
  constructor(
    readonly kind: GroceryErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "GroceryError";
  }
}

export type McpClientOptions = {
  url: string;
  /** Null when there is no grant. `rejected` is a token the server just refused. */
  getToken: (rejected?: string) => Promise<string | null>;
  /** The server refused a freshly issued token, so the grant itself is no use. */
  onRejected: () => Promise<void>;
  fetcher?: typeof globalThis.fetch;
};

export type ToolMessages = Partial<Record<GroceryErrorKind, string>>;

const defaultMessages: Record<GroceryErrorKind, string> = {
  connect: "Connect Kroger to use your saved lists and pantry.",
  offline: "Could not reach Grocery Agent. Check your connection and try again.",
  not_found: "That item could not be found. It may have been removed.",
  invalid: "Check the values and try again.",
  stale: "This changed somewhere else. Check the latest version, then try again.",
  failed: "The request failed. Try again.",
  unavailable: "This isn’t available in the app right now.",
};

const REQUEST_TIMEOUT_MS = 30_000;

/** Codes in `structuredContent.error.code`, set by the server's `errors.ts`. */
const toolErrorKinds: Record<string, GroceryErrorKind> = {
  AUTH_ERROR: "connect",
  NOT_FOUND: "not_found",
  VALIDATION_ERROR: "invalid",
  VERSION_CONFLICT: "stale",
};
const toolError = z.object({ error: z.object({ code: z.string() }) });
/** How the server's framework marks input that its schema refused. */
const invalidInput = z.object({
  "website.effect/toolError": z.object({ kind: z.literal("invalidInput") }),
});

function errorKind(error: unknown): GroceryErrorKind {
  // The SDK wraps a failure during its first request in a negotiation error.
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause instanceof GroceryError) return cause.kind;
    if (cause instanceof UnauthorizedError) return "connect";
    if (cause instanceof SdkHttpError)
      return cause.status === 401 || cause.status === 403 ? "connect" : "failed";
    if (cause instanceof ProtocolError)
      return cause.code === ProtocolErrorCode.InvalidParams ? "invalid" : "failed";
    if (cause instanceof SdkError && cause.code === SdkErrorCode.RequestTimeout) return "offline";
    if (cause instanceof SdkError && !cause.cause) return "failed";
  }
  // Anything else came from fetch: no answer reached the app.
  return "offline";
}

/**
 * Calls tools on the grocery MCP server. The server is stateless and speaks only the
 * 2026-07-28 protocol, so a connection holds nothing open. It is reused until the token it was
 * opened with is replaced (a renewal or a new grant) or a request on it fails.
 */
export function createMcpClient({
  url,
  getToken,
  onRejected,
  fetcher = globalThis.fetch,
}: McpClientOptions) {
  let connection: { token: string; client: Promise<Client> } | undefined;
  let rejected: string | undefined;

  async function requireToken() {
    const token = await getToken(rejected);
    if (!token) throw new GroceryError("connect", defaultMessages.connect);
    return token;
  }

  // Remember which token a 401 was for: a parallel call may already have replaced it.
  async function send(input: string | URL, init?: RequestInit) {
    const response = await fetcher(input, init);
    if (response.status === 401)
      rejected = new Headers(init?.headers).get("Authorization")?.replace(/^Bearer /iu, "");
    return response;
  }

  async function open() {
    const client = new Client(
      { name: "grocery-agent-mobile", version: "1" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );
    await client.connect(
      new StreamableHTTPClientTransport(new URL(url), {
        fetch: send,
        requestInit: { redirect: "error" },
        authProvider: {
          token: requireToken,
          // Makes the SDK resend once, with a new token from `token`. The server answers 401
          // before a tool runs, so this cannot repeat an edit.
          onUnauthorized: async () => {},
        },
      }),
      { timeout: REQUEST_TIMEOUT_MS },
    );
    return client;
  }

  return {
    async callTool<T>(
      name: string,
      args: Record<string, unknown>,
      result: z.ZodType<T>,
      messages: ToolMessages = {},
    ): Promise<T> {
      const fail = (kind: GroceryErrorKind, cause?: unknown) =>
        new GroceryError(kind, messages[kind] ?? defaultMessages[kind], { cause });
      let response: Awaited<ReturnType<Client["callTool"]>>;
      let used: typeof connection;

      try {
        // Without a grant there is nothing to send, not even the first protocol request.
        const token = await requireToken();
        if (connection?.token !== token) connection = { token, client: open() };
        used = connection;
        const client = await used.client;
        response = await client.callTool(
          { name, arguments: args },
          { timeout: REQUEST_TIMEOUT_MS },
        );
      } catch (error) {
        const kind = errorKind(error);
        // A parallel call may already have opened a newer connection. Keep that one.
        if (kind !== "invalid" && connection === used) connection = undefined;
        const missingGrant = error instanceof GroceryError;
        if (kind === "connect" && !missingGrant) await onRejected();
        throw fail(kind, error);
      }

      if (response.isError) {
        const code = toolError.safeParse(response.structuredContent).data?.error.code;
        if (invalidInput.safeParse(response._meta).success) throw fail("invalid");
        throw fail((code && toolErrorKinds[code]) || "failed");
      }

      const parsed = result.safeParse(response.structuredContent);
      if (!parsed.success) throw fail("failed", parsed.error);
      return parsed.data;
    },
  };
}
