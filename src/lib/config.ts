import Constants from "expo-constants";
import { shoppingResource } from "@/session-client";

type AppExtra = {
  authClientId?: unknown;
  copilotKitRuntimeUrl?: unknown;
  marketingBaseUrl?: unknown;
  /** Set only by the native test build, which talks to a local server. */
  shoppingMcpUrl?: unknown;
};

function requiredHttpUrl(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} is not configured.`);
  }
  const parsed = new URL(value);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    throw new Error(`${label} must use HTTPS.`);
  }
  return parsed.toString().replace(/\/$/u, "");
}

function extra(): AppExtra {
  return Constants.expoConfig?.extra ?? {};
}

export function getAuthClientId(): string {
  const value = extra().authClientId;
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Shared sign-in is not configured for this build.");
  }
  return value;
}

export function getRuntimeUrl(): string {
  return requiredHttpUrl(extra().copilotKitRuntimeUrl, "Grocery runtime");
}

export function getShoppingMcpUrl(): string {
  return requiredHttpUrl(extra().shoppingMcpUrl ?? shoppingResource, "Grocery tools");
}

export function getMarketingBaseUrl(): string {
  return requiredHttpUrl(extra().marketingBaseUrl, "Grocery website");
}

export function getLegalLinks() {
  const base = getMarketingBaseUrl();
  return {
    privacy: `${base}/privacy`,
    terms: `${base}/terms`,
    support: `${base}/support`,
    deleteAccount: `${base}/delete-account`,
  };
}
