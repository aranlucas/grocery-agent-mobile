import { expect, test, vi } from "vitest";
import { createHouseholdApi } from "../src/lib/household-api";

const rice = { name: "Rice", quantity: 2, added_at: 1 };

function pantryApi(respond: () => Response) {
  const requests: unknown[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const body = await request.text();
    requests.push([
      request.method,
      request.url,
      request.headers.get("Authorization"),
      body ? JSON.parse(body) : null,
    ]);
    return respond();
  });
  const api = createHouseholdApi({
    baseUrl: "https://gateway.test/",
    getToken: async () => "token",
    userId: "user",
    fetcher,
  });
  return { api, requests };
}

test("pantry calls follow the gateway contract and return the updated pantry", async () => {
  const { api, requests } = pantryApi(() => Response.json({ items: [rice] }));

  expect(await api.listPantry()).toEqual([rice]);
  expect(await api.addPantryItem("Rice", 0.5)).toEqual([rice]);
  expect(await api.setPantryItemQuantity("Rice", 2)).toEqual([rice]);
  expect(await api.removePantryItem("Rice")).toEqual([rice]);

  const url = "https://gateway.test/api/grocery/pantry";
  expect(requests).toEqual([
    ["GET", url, "Bearer token", null],
    ["POST", url, "Bearer token", { items: [{ name: "Rice", quantity: 0.5 }] }],
    ["POST", `${url}/quantity`, "Bearer token", { name: "Rice", quantity: 2 }],
    // Never `all: true`, which would clear the whole pantry.
    ["POST", `${url}/remove`, "Bearer token", { names: ["Rice"] }],
  ]);
});

test("a failed pantry call does not blame the shared list", async () => {
  const { api } = pantryApi(() => Response.json({ error: "unavailable" }, { status: 503 }));
  await expect(api.addPantryItem("Rice", 1)).rejects.toMatchObject({
    status: 503,
    message: "The pantry request failed. Try again.",
  });
});
