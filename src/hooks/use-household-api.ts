import { getShoppingMcpUrl } from "@/lib/config";
import { createGroceryApi, type GroceryApi } from "@/lib/grocery-api";
import { useAuth } from "@/shared-auth";

type Auth = ReturnType<typeof useAuth>;

// Every screen shares one client, so only the first pays for connecting. `getShoppingToken` belongs
// to one signed-in account and is replaced on sign-out, so accounts never share a client.
const apis = new WeakMap<Auth["getShoppingToken"], GroceryApi>();

function accountApi({ getShoppingToken, disconnectShopping }: Auth): GroceryApi {
  const known = apis.get(getShoppingToken);
  if (known) return known;
  const api = createGroceryApi({
    url: getShoppingMcpUrl(),
    getToken: getShoppingToken,
    onRejected: disconnectShopping,
  });
  apis.set(getShoppingToken, api);
  return api;
}

export function useHouseholdApi(): {
  api: GroceryApi;
  userId: string | null | undefined;
  /** False until the shopper grants access to their lists and pantry. */
  connected: boolean;
} {
  const auth = useAuth();
  return { api: accountApi(auth), userId: auth.userId, connected: auth.shoppingConnected };
}
