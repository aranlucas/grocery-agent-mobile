import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, test, vi } from "vitest";
import { GroceryCopilotSession } from "@/components/grocery-copilot-session";
import { ShoppingTripProvider } from "@/components/shopping-trip-provider";
import { startTrip } from "@/lib/shopping-trip";
import { createTripStore } from "@/lib/trip-store";
import { AuthProvider, useAuth } from "../src/shared-auth";
import { createSession, SessionContext } from "./helpers/grocery-agent";

const storage = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => storage.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => storage.set(key, value),
}));
vi.mock("react-native", () => ({ View: "View" }));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
vi.mock("expo-auth-session", () => ({ AuthRequest: class {}, CodeChallengeMethod: {} }));
vi.mock("expo-constants", () => ({ default: { expoConfig: { scheme: "fixture" } } }));
// Vitest points shared auth and CopilotKit at these adapters.
vi.mock("./helpers/grocery-agent", async (original) => ({
  ...(await original<typeof import("./helpers/grocery-agent")>()),
  CopilotKitProvider: "Copilot",
}));
vi.mock("@/components/grocery-agent-provider", () => ({
  GroceryAgentProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/store-mode", () => ({ StoreMode: "StoreMode" }));
vi.mock("@/components/ui/alert", () => ({ Alert: "Alert" }));
vi.mock("@/components/ui/button", () => ({ Button: "Button" }));
vi.mock("@/components/ui/spinner", () => ({ Spinner: "Spinner" }));
vi.mock("@/components/ui/text", () => ({ Text: "Text" }));

beforeEach(() => {
  storage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("EXPO_OS", "ios");
  return () => {
    onlineManager.setOnline(true);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  };
});

const buttons = (view: ReactTestRenderer) =>
  view.root.findAll((node) => String(node.type) === "Button").map((node) => node.props);
const shows = (view: ReactTestRenderer, type: string) =>
  view.root.findAll((node) => String(node.type) === type).length > 0;

async function startOffline(userId: string) {
  const session = createSession();
  const client = new QueryClient();
  onlineManager.setOnline(false);
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(
      createElement(
        SessionContext.Provider,
        { value: { ...session, auth: { ...session.auth, userId, isLoaded: true } as never } },
        createElement(
          QueryClientProvider,
          { client },
          createElement(ShoppingTripProvider, {
            userId,
            children: createElement(GroceryCopilotSession, {
              runtimeUrl: "https://gateway.test",
              children: createElement("App"),
            }),
          }),
        ),
      ),
    );
  });
  return { view, client };
}

test("with no signal the saved shop opens, stays open on reconnect, then gives way to the app", async () => {
  const store = createTripStore("ana");
  await store.load();
  await store.update(() =>
    startTrip({ source: "plan:1", title: "Dinners", items: [{ name: "Milk", detail: "" }] }),
  );

  const { view, client } = await startOffline("ana");
  expect(shows(view, "Spinner")).toBe(false);
  const keep = buttons(view).find((button) => button.children === "Keep shopping")!;
  await act(async () => keep.onPress());
  expect(shows(view, "StoreMode")).toBe(true);

  await act(async () => onlineManager.setOnline(true));
  await act(async () => void (await client.refetchQueries()));
  expect(shows(view, "StoreMode")).toBe(true);
  expect(shows(view, "App")).toBe(false);

  const [mode] = view.root.findAll((node) => String(node.type) === "StoreMode");
  await act(async () => mode!.props.onLeave());
  expect(shows(view, "App")).toBe(true);
  await act(async () => view.unmount());
  client.clear();
});

test("another account starting with no signal is not offered the saved shop", async () => {
  const store = createTripStore("ana");
  await store.load();
  await store.update(() =>
    startTrip({ source: "plan:1", title: "Dinners", items: [{ name: "Milk", detail: "" }] }),
  );
  const { view, client } = await startOffline("ben");
  expect(buttons(view).map((button) => button.children)).toEqual(["Try again"]);
  await act(async () => view.unmount());
  client.clear();
});

test.each([
  ["fails", () => Promise.reject(new Error("offline"))],
  ["hangs", () => new Promise<never>(() => {})],
])("launch opens the last account when its first request %s", async (_, request) => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(request));
  const tokenCache = {
    getToken: async (key: string) => (key.endsWith(".account") ? "ana" : "refresh"),
    saveToken: async () => {},
  };
  const seen: unknown[] = [];
  function Probe() {
    const { isLoaded, userId } = useAuth();
    seen.push(isLoaded && userId);
    return null;
  }
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(
      createElement(AuthProvider, {
        clientId: "fixture",
        runtimeUrl: "https://gateway.test",
        tokenCache,
        children: createElement(Probe),
      }),
    );
  });
  await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
  expect(seen.at(-1)).toBe("ana");
  await act(async () => view.unmount());
  vi.useRealTimers();
});
