import { useMemo } from "react";
import { getShoppingMcpUrl } from "@/lib/config";
import { createGroceryApi, type GroceryApi } from "@/lib/grocery-api";
import { useAuth } from "@/shared-auth";

export function useHouseholdApi(): {
  api: GroceryApi;
  userId: string | null | undefined;
  /** False until the shopper grants access to their lists and pantry. */
  connected: boolean;
} {
  const { getShoppingToken, disconnectShopping, shoppingConnected, userId } = useAuth();
  const api = useMemo(
    () =>
      createGroceryApi({
        url: getShoppingMcpUrl(),
        getToken: getShoppingToken,
        onRejected: disconnectShopping,
      }),
    [getShoppingToken, disconnectShopping],
  );

  return { api, userId, connected: shoppingConnected };
}
