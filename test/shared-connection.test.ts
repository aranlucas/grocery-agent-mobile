import { createElement, Fragment } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useHouseholdApi } from "@/hooks/use-household-api";
import { shoppingResource } from "../src/session-client";
import { AuthProvider, useAuth } from "../src/shared-auth";
import { startGroceryMcpServer } from "./helpers/grocery-mcp-server";

vi.mock("react-native", () => ({ View: "View" }));
vi.mock("@/components/ui/button", () => ({ Button: "Button" }));
vi.mock("@/components/ui/text", () => ({ Text: "Text" }));
vi.mock("expo-constants", () => ({ default: { expoConfig: { scheme: "fixture" } } }));
vi.mock("expo-auth-session", () => ({
  CodeChallengeMethod: {},
  AuthRequest: class {
    state = "state";
    codeVerifier = "verifier";
    promptAsync = async () => ({
      type: "success",
      params: { code: "code", state: "state" },
      url: "fixture://auth/sso-callback?code=code",
    });
  },
}));
// Vitest points shared auth at this adapter. These tests need the real one.
vi.mock("./helpers/grocery-agent", () => import("../src/shared-auth"));

let server: Awaited<ReturnType<typeof startGroceryMcpServer>>;
let view: ReactTestRenderer;
let auth: ReturnType<typeof useAuth>;
let screens: ReturnType<typeof useHouseholdApi>[];
let requests: { method: string; token: string }[];
/** Who the sign-in page signs in. */
let account: string;

function Screen({ index }: { index: number }) {
  auth = useAuth();
  screens[index] = useHouseholdApi();
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  server = await startGroceryMcpServer();
  [screens, requests, account] = [[], [], "ana"];
  let issued = 0;
  const network = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const token = new Headers(init?.headers).get("Authorization")?.replace("Bearer ", "") ?? "";
    if (url.endsWith("/oauth2/token")) {
      const access_token = `${account}-${++issued}`;
      server.state.tokens.add(access_token);
      return Response.json({ access_token, refresh_token: "refresh", expires_in: 900 });
    }
    if (url.endsWith("/session")) return Response.json({ sub: token.split("-")[0] });
    expect(url).toBe(shoppingResource);
    requests.push({ method: JSON.parse(String(init?.body)).method, token });
    return network(server.url, init);
  });
  await act(async () => {
    view = create(
      createElement(AuthProvider, {
        clientId: "fixture",
        runtimeUrl: "https://gateway.test",
        children: createElement(
          Fragment,
          null,
          createElement(Screen, { index: 0 }),
          createElement(Screen, { index: 1 }),
        ),
      }),
    );
  });
  await act(async () => auth.signIn());
  await act(async () => auth.connectShopping());
});
afterEach(async () => {
  await act(async () => view.unmount());
  vi.unstubAllGlobals();
  await server.close();
});

const methods = () => requests.splice(0).map(({ method }) => method);

test("screens opened together or later share one connection", async () => {
  await Promise.all([screens[0]!.api.listLists(), screens[1]!.api.listPantry()]);
  expect(methods()).toEqual(["server/discover", "tools/call", "tools/call"]);
  await screens[1]!.api.listLists();
  expect(methods()).toEqual(["tools/call"]);
});

test("connecting Kroger again opens a new connection with the new grant", async () => {
  await screens[0]!.api.listLists();
  const old = requests.splice(0)[0]!.token;
  await act(async () => auth.connectShopping());
  await screens[0]!.api.listLists();
  expect(requests.map(({ method }) => method)).toEqual(["server/discover", "tools/call"]);
  expect(requests.map(({ token }) => token)).not.toContain(old);
});

test("signing out ends the connection, and the next account opens its own", async () => {
  const anas = screens[0]!.api;
  await anas.listLists();
  await act(async () => auth.signOut());
  requests.length = 0;
  await expect(anas.listLists()).rejects.toMatchObject({ kind: "connect" });
  expect(requests).toEqual([]);

  account = "ben";
  await act(async () => auth.signIn());
  await act(async () => auth.connectShopping());
  expect(screens[0]!.api).not.toBe(anas);
  await screens[0]!.api.listLists();
  expect(requests.map(({ method }) => method)).toEqual(["server/discover", "tools/call"]);
  expect(requests.every(({ token }) => token.startsWith("ben-"))).toBe(true);

  // A screen still holding the first account's client cannot send anything as either account.
  requests.length = 0;
  await expect(anas.listLists()).rejects.toMatchObject({ kind: "connect" });
  expect(requests).toEqual([]);
});

test("a failed request is followed by a new connection", async () => {
  await screens[0]!.api.listLists();
  server.state.onRequest = (response) => Boolean(response.destroy());
  await expect(screens[0]!.api.listLists()).rejects.toMatchObject({ kind: "offline" });
  server.state.onRequest = undefined;
  requests.length = 0;
  await screens[1]!.api.listLists();
  expect(methods()).toEqual(["server/discover", "tools/call"]);
});
