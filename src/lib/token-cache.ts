import * as SecureStore from "expo-secure-store";
import type { TokenCache } from "@/session-client";

// expo-secure-store has no web implementation (its getItemAsync rejects), and a refresh token
// does not belong in localStorage. On web, hold the grant in memory for the page's lifetime.
export function createTokenCache(): TokenCache {
  const memory = new Map<string, string>();
  const onWeb = () => process.env.EXPO_OS === "web";
  return {
    async getToken(key) {
      return onWeb() ? (memory.get(key) ?? null) : SecureStore.getItemAsync(key);
    },
    async saveToken(key, value) {
      if (onWeb()) memory.set(key, value);
      else await SecureStore.setItemAsync(key, value);
    },
  };
}
