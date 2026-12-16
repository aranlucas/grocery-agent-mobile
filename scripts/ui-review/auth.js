import { reviewUser, useReview } from "@/review-fixtures";
export { AuthProvider } from "./auth-components";
export function useAuth() {
  const state = useReview();
  return {
    userId: state.signedIn ? reviewUser.id : null,
    isLoaded: true,
    getToken: async () => "local-fixture",
    signIn: async () => globalThis.__groceryReview.scenario("content"),
    signOut: async () => globalThis.__groceryReview.scenario("signed-out"),
    connectShopping: async () => {},
    shoppingToken: state.connected ? "fixture" : undefined,
  };
}
