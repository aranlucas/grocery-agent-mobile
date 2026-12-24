import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/client";
import type { AuthRequest, AuthRequestConfig } from "expo-auth-session";
import { z } from "zod";
import { callback, verifiedSubject } from "./session-policy";

const issuer = "https://auth.aranlucas.workers.dev/api/auth";

/** The grocery MCP server, and the audience its tokens are issued for. */
export const shoppingResource = "https://ai-meal-planner-mcp.aranlucas.workers.dev/mcp";

// The stored grant names its owner, so another account on this device can never use it.
const storedShopping = z.object({ owner: z.string().min(1), refreshToken: z.string().min(1) });

export type TokenCache = {
  getToken(key: string): Promise<string | null>;
  saveToken(key: string, value: string): Promise<void>;
};

class InvalidGrant extends Error {}

type Grant = { access_token: string; expires_in: number; refresh_token?: string };

export type Session = { userId: string; token: string; expires: number };

/** `connected` holds while a grant exists, even when no current token could be fetched. */
export type Shopping = { connected: boolean; token?: string; expires?: number };

type ShoppingGrant = { owner: string; refreshToken: string; token: string; expires: number };

export type Options = { clientId: string; runtimeUrl: string; tokenCache?: TokenCache };

export function createSession(
  { clientId, runtimeUrl, tokenCache }: Options,
  update: (value: Session | null) => void,
  scheme: string | string[] | undefined,
  start: (
    options: Omit<AuthRequestConfig, "codeChallengeMethod"> & { codeChallengeMethod: "S256" },
  ) => Pick<AuthRequest, "promptAsync" | "state" | "codeVerifier">,
  transport: typeof fetch,
  updateShopping: (value: Shopping) => void = () => {},
) {
  const auth = createAuthClient({
    baseURL: issuer,
    fetchOptions: {
      redirect: "error",
      retry: 0,
      customFetchImpl: (...request) => send(...request),
    },
    plugins: [oauthProviderClient()],
  });

  const resource = runtimeUrl.replace(/\/+$/u, "");

  if (!clientId.trim() || !resource.startsWith("https://"))
    throw new Error("Configure the shared auth client ID and HTTPS gateway.");
  const redirectUri = callback(scheme);
  const key = "sidequest." + encodeURIComponent(clientId + "." + resource).replaceAll("%", "_");
  const accountKey = key + ".account";
  let current: Session | null = null;
  let refreshToken = "";
  let pending: Promise<string | null> | undefined;
  let generation = 0;
  const shoppingKey = key + ".shopping";
  let shopping: ShoppingGrant | null = null;
  let pendingShopping: { owner: string; token: Promise<string | null> } | undefined;
  // Sign-out, reconnecting and a refused grant each make an older refresh result stale.
  let shoppingGeneration = 0;
  let unreachable = false;

  const send: typeof fetch = async (...request) => {
    try {
      const response = await transport(...request);
      unreachable = false;
      return response;
    } catch (error) {
      unreachable = true;
      throw error;
    }
  };

  async function exchange(target: string, params: Record<string, string>) {
    const { data, error } = await auth.$fetch<Grant>("/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, resource: target, ...params }).toString(),
    });

    if (error?.status === 400 && "error" in error && error.error === "invalid_grant")
      throw new InvalidGrant();

    if (error || !data?.access_token || !(data.expires_in > 0))
      throw new Error("Please sign in again.");

    return data;
  }

  async function authorize(target: string, scopes: string[]) {
    const request = start({
      clientId,
      redirectUri,
      scopes,
      usePKCE: true,
      codeChallengeMethod: "S256",
      extraParams: { resource: target },
    });

    const result = await request.promptAsync({
      authorizationEndpoint: issuer + "/oauth2/authorize",
    });

    if (
      result.type !== "success" ||
      result.params.state !== request.state ||
      !result.params.code ||
      !request.codeVerifier ||
      result.url.split("?")[0] !== redirectUri ||
      (result.params.iss && result.params.iss !== issuer)
    )
      throw new Error("Authorization was not completed.");

    return exchange(target, {
      grant_type: "authorization_code",
      code: result.params.code,
      code_verifier: request.codeVerifier,
      redirect_uri: redirectUri,
    });
  }

  async function verify(token: string, expected?: string, storeToken?: string) {
    const headers = new Headers({ Authorization: "Bearer " + token });

    if (storeToken) headers.set("X-Kroger-Access-Token", storeToken);
    const response = await send(resource + "/session", { redirect: "error", headers });

    return verifiedSubject(response.ok, await response.json(), expected);
  }

  async function save(grant: Grant, version: number, rotating: boolean, expected?: string) {
    if (version !== generation) return null;

    // Rotation invalidates the old credential even when the gateway is offline.
    if (rotating && grant.refresh_token) {
      refreshToken = grant.refresh_token;
      await tokenCache?.saveToken(key, refreshToken);
    }
    const userId = await verify(grant.access_token, expected);

    if (version !== generation) return null;
    if (!rotating) {
      // Name the new account before its credential, so neither can point at someone else's shop.
      await tokenCache?.saveToken(accountKey, userId);
      if (version !== generation) return null;
      refreshToken = grant.refresh_token ?? "";
      await tokenCache?.saveToken(key, refreshToken);
      if (version !== generation) return null;
    }
    current = { userId, token: grant.access_token, expires: Date.now() + grant.expires_in * 1000 };
    update(current);
    if (rotating) {
      try {
        // Sessions from before this key existed learn it here.
        await tokenCache?.saveToken(accountKey, userId);
      } catch {
        // Only a start without signal needs it. The credential itself is already saved.
      }
    }

    return version === generation ? grant.access_token : null;
  }

  /**
   * Name the account that last signed in here when it cannot be reached at launch, so its
   * on-device shop can open. There is no token: requests still need a verified refresh, and
   * that refresh must be for this same account.
   */
  async function reopen() {
    const version = generation;
    if (current || !refreshToken || !(unreachable || pending)) return false;
    const userId = await tokenCache?.getToken(accountKey);

    if (!userId || version !== generation || current) return Boolean(current);
    current = { userId, token: "", expires: 0 };
    update(current);
    // A storage failure only means the shopper is asked to connect again.
    await restoreShopping().catch(() => {});

    return true;
  }

  async function signOut() {
    generation++;
    refreshToken = "";
    current = null;
    update(null);
    await Promise.all([tokenCache?.saveToken(key, ""), disconnectShopping()]);
    await tokenCache?.saveToken(accountKey, "");
  }

  async function refresh() {
    const version = generation;

    try {
      if (!refreshToken) refreshToken = (await tokenCache?.getToken(key)) ?? "";

      if (!refreshToken || version !== generation) return null;

      return await save(
        await exchange(resource, { grant_type: "refresh_token", refresh_token: refreshToken }),
        version,
        true,
        current?.userId,
      );
    } catch (error) {
      if (version !== generation) return null;
      if (!(error instanceof InvalidGrant)) throw error;
      await signOut();

      return null;
    }
  }

  async function getToken(expected?: string) {
    if (expected !== undefined && current?.userId !== expected) return null;
    if (current && current.expires > Date.now() + 30000) return current.token;
    pending ??= refresh().finally(() => {
      pending = undefined;
    });

    return pending;
  }

  async function signIn() {
    const version = ++generation;
    await save(await authorize(resource, ["agents:access", "offline_access"]), version, false);
  }

  async function disconnectShopping() {
    shoppingGeneration++;
    shopping = null;
    updateShopping({ connected: false });
    await tokenCache?.saveToken(shoppingKey, "");
  }

  /** The grant of the signed-in account, read from storage after a restart. */
  async function loadShopping(owner: string) {
    if (shopping?.owner === owner) return shopping;
    const version = shoppingGeneration;
    const raw = await tokenCache?.getToken(shoppingKey);

    if (version !== shoppingGeneration || !raw) return null;
    let saved: z.infer<typeof storedShopping> | undefined;

    try {
      saved = storedShopping.safeParse(JSON.parse(raw)).data;
    } catch {
      // An unreadable grant is the same as none: the shopper connects again.
    }

    if (saved?.owner !== owner || current?.userId !== owner) return null;
    shopping = { ...saved, token: "", expires: 0 };

    return shopping;
  }

  async function saveShopping(owner: string, grant: Grant, version: number, previous = "") {
    if (version !== shoppingGeneration) return null;
    const next = {
      owner,
      refreshToken: grant.refresh_token ?? previous,
      token: grant.access_token,
      expires: Date.now() + grant.expires_in * 1000,
    };
    shopping = next;

    // Store the rotated token before using the access token: the old one is already spent.
    if (next.refreshToken)
      await tokenCache?.saveToken(
        shoppingKey,
        JSON.stringify({ owner, refreshToken: next.refreshToken }),
      );

    if (version !== shoppingGeneration) return null;
    updateShopping({ connected: true, token: next.token, expires: next.expires });

    return next.token;
  }

  async function refreshShopping(owner: string) {
    const version = shoppingGeneration;
    const saved = await loadShopping(owner);

    if (version !== shoppingGeneration) return null;

    if (!saved?.refreshToken) {
      await disconnectShopping();

      return null;
    }

    try {
      return await saveShopping(
        owner,
        await exchange(shoppingResource, {
          grant_type: "refresh_token",
          refresh_token: saved.refreshToken,
        }),
        version,
        saved.refreshToken,
      );
    } catch (error) {
      if (version !== shoppingGeneration) return null;
      if (!(error instanceof InvalidGrant)) throw error;
      await disconnectShopping();

      return null;
    }
  }

  /** Reports whether this account is connected, without waiting for the network. */
  async function restoreShopping() {
    const owner = current?.userId;

    if (!owner) return;
    const saved = await loadShopping(owner);

    // Keep a token that arrived while this was reading.
    if (current?.userId === owner)
      updateShopping(
        saved?.token
          ? { connected: true, token: saved.token, expires: saved.expires }
          : { connected: Boolean(saved) },
      );
  }

  /**
   * A current token for the grocery MCP server, or null when the shopper has to connect.
   * Pass `rejected` when the server refused a token, to replace it before it expires.
   */
  async function getShoppingToken(expected: string, rejected?: string) {
    if (current?.userId !== expected) return null;
    if (
      shopping?.owner === expected &&
      shopping.expires > Date.now() + 30000 &&
      shopping.token !== rejected
    )
      return shopping.token;
    if (pendingShopping?.owner === expected) return pendingShopping.token;
    const pendingToken = refreshShopping(expected).finally(() => {
      if (pendingShopping?.token === pendingToken) pendingShopping = undefined;
    });
    pendingShopping = { owner: expected, token: pendingToken };

    return pendingToken;
  }

  async function connect() {
    const owner = current?.userId;
    const version = generation;

    if (!owner) throw new Error("Sign in first.");
    const grant = await authorize(shoppingResource, ["mcp:tools", "offline_access"]);
    const token = await getToken();

    if (!token) throw new Error("Please sign in again.");
    await verify(token, owner, grant.access_token);

    if (version !== generation) throw new Error("Account changed.");
    await saveShopping(owner, grant, ++shoppingGeneration);
  }

  return {
    getToken,
    reopen,
    signIn,
    signOut,
    connect,
    restoreShopping,
    getShoppingToken,
    disconnectShopping,
  };
}
