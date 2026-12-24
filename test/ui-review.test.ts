import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { expect, onTestFinished, test, vi } from "vitest";
import { useKrogerConnection } from "@/hooks/use-kroger-connection";

vi.mock("@/shared-auth", () => import("../scripts/ui-review/fixtures.jsx"));

test("UI review connects locally and keeps the connection after a failed reconnect", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const client = new QueryClient();
  let connection!: ReturnType<typeof useKrogerConnection>;
  let renderer!: ReturnType<typeof create>;
  function Probe() {
    connection = useKrogerConnection();
    return null;
  }
  await act(async () => {
    renderer = create(createElement(QueryClientProvider, { client }, createElement(Probe)));
  });
  onTestFinished(async () => {
    await act(async () => renderer.unmount());
    client.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  async function attempt(action: () => Promise<boolean>, success: boolean) {
    await act(async () => {
      const result = action();
      await vi.runAllTimersAsync();
      expect(await result).toBe(success);
    });
  }

  const review = (
    globalThis as typeof globalThis & {
      __groceryReview: { failNext(): void; scenario(name: string): void };
    }
  ).__groceryReview;
  await act(async () => review.scenario("disconnected"));
  expect(connection.connected).toBe(false);
  await attempt(connection.connect, true);
  expect(connection.connected).toBe(true);

  review.failNext();
  await attempt(connection.reconnect, false);
  expect(connection.error).toContain("Could not reach Grocery Agent");
  expect(connection.connected).toBe(true);
  await attempt(connection.reconnect, true);
  expect(connection.error).toBe("");
});
