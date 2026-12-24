import { afterEach, expect, it, vi } from "vitest";
import { createSession, shoppingResource } from "../src/session-client";

const fixture = { state: "state", issuer: "https://auth.aranlucas.workers.dev/api/auth" };

const start: Parameters<typeof createSession>[3] = (config) => {
  expect(config).toMatchObject({
    usePKCE: true,
    codeChallengeMethod: "S256",
    redirectUri: "fixture://auth/sso-callback",
  });

  return {
    state: "state",
    codeVerifier: "test-verifier",
    promptAsync: async (discovery) => {
      expect(discovery).toEqual({
        authorizationEndpoint: "https://auth.aranlucas.workers.dev/api/auth/oauth2/authorize",
      });

      return {
        type: "success",
        error: null,
        errorCode: null,
        authentication: null,
        params: { code: "test-code", state: fixture.state, iss: fixture.issuer },
        url: "fixture://auth/sso-callback?code=test-code",
      };
    },
  };
};

const options = { clientId: "fixture", runtimeUrl: "https://gateway.test" };

afterEach(() => {
  fixture.state = "state";
  fixture.issuer = "https://auth.aranlucas.workers.dev/api/auth";
});

it("rejects mismatched state or issuer before exchange", async () => {
  const transport = vi.fn();

  const client = createSession(options, vi.fn(), "fixture", start, transport);
  fixture.state = "wrong";
  await expect(client.signIn()).rejects.toThrow();
  fixture.state = "state";
  fixture.issuer = "https://other.test";
  await expect(client.signIn()).rejects.toThrow();
  expect(transport).not.toHaveBeenCalled();
});

it("exchanges the PKCE code through Better Auth and verifies the bearer before storing a session", async () => {
  const transport = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 900 }),
    )
    .mockResolvedValueOnce(Response.json({ sub: "owner" }));

  const update = vi.fn();
  const saveToken = vi.fn();

  const client = createSession(
    { ...options, tokenCache: { saveToken, getToken: async () => null } },
    update,
    "fixture",
    start,
    transport,
  );

  await client.signIn();
  expect(String(transport.mock.calls[0]?.[0])).toBe(
    "https://auth.aranlucas.workers.dev/api/auth/oauth2/token",
  );
  expect(Object.fromEntries(new URLSearchParams(transport.mock.calls[0]?.[1].body))).toEqual({
    grant_type: "authorization_code",
    client_id: "fixture",
    resource: options.runtimeUrl,
    code: "test-code",
    code_verifier: "test-verifier",
    redirect_uri: "fixture://auth/sso-callback",
  });
  expect(transport.mock.calls[1]?.[0]).toBe("https://gateway.test/session");
  expect(transport.mock.calls[1]?.[1].headers.get("Authorization")).toBe("Bearer access");
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ userId: "owner" }));
  expect(saveToken).toHaveBeenCalledWith(expect.any(String), "refresh");
  await client.signOut();
  expect(saveToken).toHaveBeenLastCalledWith(expect.any(String), "");
  expect(await client.getToken()).toBeNull();
});

it("serializes refresh rotation and refuses stale account callbacks", async () => {
  const transport = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ access_token: "fresh", refresh_token: "rotated", expires_in: 900 }),
    )
    .mockResolvedValueOnce(Response.json({ sub: "owner" }));
  const saveToken = vi.fn();
  const client = createSession(
    { ...options, tokenCache: { saveToken, getToken: async () => "stored" } },
    vi.fn(),
    "fixture",
    start,
    transport,
  );
  expect(await Promise.all([client.getToken(), client.getToken()])).toEqual(["fresh", "fresh"]);
  expect(transport).toHaveBeenCalledTimes(2);
  expect(new URLSearchParams(transport.mock.calls[0]?.[1].body).get("refresh_token")).toBe(
    "stored",
  );
  expect(saveToken).toHaveBeenCalledWith(expect.any(String), "rotated");
  expect(await client.getToken("another")).toBeNull();
});

it("never accepts shopping consent from a different account", async () => {
  const transport = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ access_token: "gateway", expires_in: 900 }))
    .mockResolvedValueOnce(Response.json({ sub: "owner" }))
    .mockResolvedValueOnce(Response.json({ access_token: "shopping", expires_in: 900 }))
    .mockResolvedValueOnce(Response.json({ sub: "different" }));
  const client = createSession(options, vi.fn(), "fixture", start, transport);
  await client.signIn();
  await expect(client.connect()).rejects.toThrow();
  expect(transport.mock.calls[3]?.[1].headers.get("X-Kroger-Access-Token")).toBe("shopping");
});

it("retains credentials offline and persists rotation before gateway retry", async () => {
  const grant = () =>
    Response.json({ access_token: "fresh", refresh_token: "rotated", expires_in: 900 });
  const transport = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(grant())
    .mockResolvedValueOnce(Response.json({}, { status: 503 }))
    .mockResolvedValueOnce(grant())
    .mockResolvedValueOnce(Response.json({ sub: "owner" }));
  const saveToken = vi.fn();
  const update = vi.fn();
  const client = createSession(
    { ...options, tokenCache: { saveToken, getToken: async () => "stored" } },
    update,
    "fixture",
    start,
    transport,
  );
  await expect(client.getToken()).rejects.toThrow();
  expect(saveToken).not.toHaveBeenCalled();
  await expect(client.getToken()).rejects.toThrow();
  expect(update).not.toHaveBeenCalled();
  expect(saveToken).toHaveBeenCalledWith(expect.any(String), "rotated");
  expect(await client.getToken()).toBe("fresh");
  expect(new URLSearchParams(transport.mock.calls[3]?.[1].body).get("refresh_token")).toBe(
    "rotated",
  );
});

it("clears stored credentials on invalid_grant", async () => {
  const transport = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ error: "invalid_grant" }, { status: 400 }));
  const saveToken = vi.fn();
  const update = vi.fn();
  const client = createSession(
    { ...options, tokenCache: { saveToken, getToken: async () => "expired" } },
    update,
    "fixture",
    start,
    transport,
  );
  expect(await client.getToken()).toBeNull();
  expect(saveToken).toHaveBeenCalledWith(expect.any(String), "");
  expect(update).toHaveBeenCalledWith(null);
});

// One device's stored credentials, and an auth server and gateway that answer for `sub`.
function shoppingDevice() {
  const stored = new Map<string, string>();
  const requests: { resource: string; refresh: string | null }[] = [];
  const device = {
    sub: "owner",
    offline: false,
    shopping: (): Response | Promise<Response> => grantFor("shop"),
  };
  let issued = 0;
  const grantFor = (kind: string) =>
    Response.json({
      access_token: `${kind}-access-${++issued}`,
      refresh_token: `${kind}-refresh-${issued}`,
      expires_in: 900,
    });
  const transport = vi.fn(async (input: unknown, init?: RequestInit) => {
    if (device.offline) throw new Error("offline");
    if (String(input).endsWith("/session")) return Response.json({ sub: device.sub });
    const params = new URLSearchParams(init?.body as string);
    const resource = params.get("resource") ?? "";
    requests.push({ resource, refresh: params.get("refresh_token") });
    return resource === shoppingResource ? device.shopping() : grantFor("main");
  });
  const scopes: string[][] = [];
  function launch(offline = false) {
    device.offline = offline;
    const updateShopping = vi.fn();
    const client = createSession(
      {
        ...options,
        tokenCache: {
          getToken: async (key) => stored.get(key) ?? null,
          saveToken: async (key, value) => void stored.set(key, value),
        },
      },
      vi.fn(),
      "fixture",
      (config) => {
        scopes.push(config.scopes ?? []);
        return start(config);
      },
      transport as unknown as typeof fetch,
      updateShopping,
    );
    return { client, updateShopping };
  }
  const shoppingRefreshes = () =>
    requests.filter((entry) => entry.resource === shoppingResource && entry.refresh !== null);
  return { device, stored, launch, scopes, shoppingRefreshes, grantFor };
}

it("keeps shopping access after a restart by storing and rotating its own refresh token", async () => {
  const { launch, scopes, shoppingRefreshes, stored } = shoppingDevice();
  const first = launch();
  await first.client.signIn();
  await first.client.connect();
  expect(scopes.at(-1)).toEqual(["mcp:tools", "offline_access"]);
  expect(await first.client.getShoppingToken("owner")).toMatch(/^shop-access/);
  expect(shoppingRefreshes()).toEqual([]);

  for (let restart = 1; restart <= 2; restart++) {
    const saved = [...stored.values()].find((value) => value.includes("shop-refresh"));
    const { client, updateShopping } = launch();
    await client.getToken();
    await client.restoreShopping();
    expect(updateShopping).toHaveBeenLastCalledWith({ connected: true });
    const tokens = await Promise.all([
      client.getShoppingToken("owner"),
      client.getShoppingToken("owner"),
    ]);
    expect(tokens[0]).toMatch(/^shop-access/);
    expect(tokens[1]).toBe(tokens[0]);
    // One use per refresh token: a replay makes the auth server end the grant.
    expect(shoppingRefreshes()).toHaveLength(restart);
    expect(saved).toContain(shoppingRefreshes().at(-1)?.refresh);
    expect([...stored.values()].join()).not.toContain("access");
  }
});

it("stays connected while offline, and asks to connect again only when the grant has ended", async () => {
  const { device, launch, grantFor, stored } = shoppingDevice();
  const first = launch();
  await first.client.signIn();
  await first.client.connect();
  const { client, updateShopping } = launch();
  await client.getToken();
  await client.restoreShopping();

  device.shopping = () => Promise.reject(new Error("offline"));
  await expect(client.getShoppingToken("owner")).rejects.toThrow();
  expect(updateShopping).toHaveBeenLastCalledWith({ connected: true });

  device.shopping = () => grantFor("shop");
  const token = await client.getShoppingToken("owner");
  expect(token).toMatch(/^shop-access/);

  // The server refused a token that has not expired: refresh now rather than resend it.
  expect(await client.getShoppingToken("owner", token!)).not.toBe(token);

  device.shopping = () => Response.json({ error: "invalid_grant" }, { status: 400 });
  const current = await client.getShoppingToken("owner");
  expect(await client.getShoppingToken("owner", current!)).toBeNull();
  expect(updateShopping).toHaveBeenLastCalledWith({ connected: false });
  expect([...stored.values()].join()).not.toContain("shop-refresh");
  expect(await client.getToken("owner")).toMatch(/^main-access/);
});

it("never uses one account's shopping access for another account", async () => {
  const { device, launch, stored } = shoppingDevice();
  const { client, updateShopping } = launch();
  await client.signIn();
  await client.connect();
  const leftBehind = [...stored];
  await client.signOut();
  expect([...stored.values()].join("")).toBe("");
  expect(updateShopping).toHaveBeenLastCalledWith({ connected: false });

  device.sub = "other";
  await client.signIn();
  expect(await client.getShoppingToken("owner")).toBeNull();
  expect(await client.getShoppingToken("other")).toBeNull();

  // Even if clearing had failed, the stored grant names its owner.
  for (const [key, value] of leftBehind) if (value.includes("shop")) stored.set(key, value);
  const next = launch();
  await next.client.getToken();
  await next.client.restoreShopping();
  expect(next.updateShopping).toHaveBeenLastCalledWith({ connected: false });
  expect(await next.client.getShoppingToken("other")).toBeNull();
});

it("drops a shopping refresh that finishes after sign-out", async () => {
  const { device, launch, grantFor, stored } = shoppingDevice();
  const first = launch();
  await first.client.signIn();
  await first.client.connect();
  const { client, updateShopping } = launch();
  await client.getToken();
  await client.restoreShopping();
  const answer = Promise.withResolvers<Response>();
  device.shopping = () => answer.promise;
  const pending = client.getShoppingToken("owner");
  await client.signOut();
  answer.resolve(grantFor("shop"));
  expect(await pending).toBeNull();
  expect(updateShopping).toHaveBeenLastCalledWith({ connected: false });
  expect([...stored.values()].join("")).toBe("");
});

it("still counts as connected when the app opens without signal", async () => {
  const { device, launch } = shoppingDevice();
  const first = launch();
  await first.client.signIn();
  await first.client.connect();
  const { client, updateShopping } = launch(true);
  await expect(client.getToken()).rejects.toThrow();
  expect(await client.reopen()).toBe(true);
  expect(updateShopping).toHaveBeenLastCalledWith({ connected: true });

  // Signal returns, and a late restore must not take the new token away from chat.
  device.offline = false;
  const token = await client.getShoppingToken("owner");
  await client.restoreShopping();
  expect(updateShopping).toHaveBeenLastCalledWith(expect.objectContaining({ token }));
});

function deviceTokens(entries: Record<string, string> = {}) {
  const saved = new Map(Object.entries(entries));
  return {
    saved,
    tokenCache: {
      getToken: async (key: string) => saved.get(key) ?? null,
      saveToken: async (key: string, value: string) => void saved.set(key, value),
    },
  };
}
const grant = (name: string) =>
  Response.json({ access_token: name, refresh_token: `${name}-refresh`, expires_in: 900 });

it("reopens the last account without signal, and only a refresh for that account gets a token", async () => {
  const { tokenCache } = deviceTokens();
  const signedIn = vi
    .fn()
    .mockResolvedValueOnce(grant("first"))
    .mockResolvedValueOnce(Response.json({ sub: "owner" }));
  await createSession({ ...options, tokenCache }, vi.fn(), "fixture", start, signedIn).signIn();

  const transport = vi.fn().mockRejectedValueOnce(new Error("offline"));
  const update = vi.fn();
  const restarted = createSession({ ...options, tokenCache }, update, "fixture", start, transport);
  await expect(restarted.getToken()).rejects.toThrow();
  expect(await restarted.reopen()).toBe(true);
  expect(update).toHaveBeenLastCalledWith({ userId: "owner", token: "", expires: 0 });

  transport
    .mockResolvedValueOnce(grant("other"))
    .mockResolvedValueOnce(Response.json({ sub: "somebody-else" }));
  await expect(restarted.getToken("owner")).rejects.toThrow();
  transport
    .mockResolvedValueOnce(grant("second"))
    .mockResolvedValueOnce(Response.json({ sub: "owner" }));
  expect(await restarted.getToken("owner")).toBe("second");
});

it("does not reopen an account that signed out or that the gateway refused", async () => {
  const { tokenCache, saved } = deviceTokens();
  const transport = vi
    .fn()
    .mockResolvedValueOnce(grant("first"))
    .mockResolvedValueOnce(Response.json({ sub: "owner" }));
  const client = createSession({ ...options, tokenCache }, vi.fn(), "fixture", start, transport);
  await client.signIn();

  const refused = vi
    .fn()
    .mockResolvedValueOnce(grant("next"))
    .mockResolvedValueOnce(Response.json({}, { status: 403 }));
  const update = vi.fn();
  const restarted = createSession({ ...options, tokenCache }, update, "fixture", start, refused);
  await expect(restarted.getToken()).rejects.toThrow();
  expect(await restarted.reopen()).toBe(false);

  await client.signOut();
  expect([...saved.values()]).toEqual(["", "", ""]);
  const signedOut = createSession({ ...options, tokenCache }, update, "fixture", start, vi.fn());
  expect(await signedOut.getToken()).toBeNull();
  expect(await signedOut.reopen()).toBe(false);
  expect(update).not.toHaveBeenCalled();
});
