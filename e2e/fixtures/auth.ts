// CI-only identity adapter. Production shared auth is never replaced without GROCERY_E2E=1.
const auth = {
  userId: "fixture-user",
  getToken: async () => "fixture-token",
  shoppingConnected: true,
  shoppingToken: "fixture-token",
  getShoppingToken: async () => "fixture-token",
  connectShopping: async () => {},
  disconnectShopping: async () => {},
};

export function useAuth() {
  return auth;
}
