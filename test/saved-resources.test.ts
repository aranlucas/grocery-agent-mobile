import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { expect, onTestFinished, test, vi } from "vitest";
import { useSavedResources } from "@/hooks/use-saved-resources";
import { groceryQueryKeys } from "@/lib/query-keys";

const listHouseholds = vi.hoisted(() => vi.fn(async () => [{ id: "home", name: "Home" }]));
vi.mock("@/hooks/use-household-api", () => ({
  useHouseholdApi: () => ({ userId: "user", connected: true, api: { listHouseholds } }),
}));

test("overlapping saved refreshes share reads, and a later refresh fetches again", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(groceryQueryKeys.households("user"), [{ id: "home", name: "Home" }]);
  client.setQueryData(groceryQueryKeys.lists("user", null), []);
  client.setQueryData(groceryQueryKeys.lists("user", "home"), []);

  const load = vi.fn(async (_api: unknown, householdId?: string) => [householdId ?? "personal"]);
  let refresh!: () => Promise<void>;
  function Probe() {
    refresh = useSavedResources({ queryKey: groceryQueryKeys.lists, load }).refresh;
    return null;
  }
  let renderer!: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(createElement(QueryClientProvider, { client }, createElement(Probe)));
  });
  onTestFinished(async () => {
    await act(async () => renderer.unmount());
    client.clear();
    vi.unstubAllGlobals();
  });

  await act(async () => {
    await Promise.all([refresh(), refresh()]);
  });
  expect([listHouseholds.mock.calls.length, load.mock.calls.length]).toEqual([1, 2]);
  expect(client.getQueryData(groceryQueryKeys.lists("user", null))).toEqual(["personal"]);
  expect(client.getQueryData(groceryQueryKeys.lists("user", "home"))).toEqual(["home"]);

  await act(refresh);
  expect(listHouseholds).toHaveBeenCalledTimes(2);
  expect(load).toHaveBeenCalledTimes(4);
});
