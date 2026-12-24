import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { AuthRequest, CodeChallengeMethod } from "expo-auth-session";
import Constants from "expo-constants";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createSession, type Options, type Session, type Shopping } from "./session-client";

export type { TokenCache } from "./session-client";

type SessionClient = ReturnType<typeof createSession>;

type AuthState = Pick<SessionClient, "signIn" | "signOut" | "disconnectShopping"> & {
  userId: string | null;
  isLoaded: boolean;
  getToken: () => Promise<string | null>;
  /** The shopper has granted access to their lists and pantry. Stays true while offline. */
  shoppingConnected: boolean;
  /** The current token, for the chat gateway. Missing until the first refresh after a restart. */
  shoppingToken?: string;
  /** Refreshes when needed; null means the shopper has to connect. */
  getShoppingToken: (rejected?: string) => Promise<string | null>;
  connectShopping: () => Promise<void>;
};

// A weak signal can leave the first request hanging instead of failing.
const SLOW_LAUNCH_MS = 8000;

const Context = createContext<AuthState | null>(null);

export function useAuth() {
  const state = useContext(Context);

  if (!state) throw new Error("Missing auth provider.");

  return state;
}

export function AuthProvider({ children, ...options }: Options & { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [store, setStore] = useState<Shopping>({ connected: false });
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [failedAttempt, setFailedAttempt] = useState<number>();

  const [client] = useState(() =>
    createSession(
      options,
      setSession,
      Constants.expoConfig?.scheme,
      (config) => new AuthRequest({ ...config, codeChallengeMethod: CodeChallengeMethod.S256 }),
      fetch,
      setStore,
    ),
  );

  useEffect(() => {
    let active = true;
    // With no signal, open as the account that last signed in here. Nothing is sent without a
    // verified refresh, but a shop saved on this device stays usable.
    const reopen = async () => {
      const reopened = await client.reopen().catch(() => false);
      if (active && reopened) setLoaded(true);
      return reopened;
    };
    const slowLaunch = setTimeout(() => void reopen(), SLOW_LAUNCH_MS);
    void client.getToken().then(
      async () => {
        // A storage failure only means the shopper is asked to connect again.
        await client.restoreShopping().catch(() => {});
        if (active) setLoaded(true);
      },
      async () => {
        if (!(await reopen()) && active) setFailedAttempt(retry);
      },
    );
    return () => {
      active = false;
      clearTimeout(slowLaunch);
    };
  }, [client, retry]);
  useEffect(() => {
    if (!store.expires) return undefined;

    // Never send an expired token to the gateway. The next refresh supplies a new one.
    const timer = setTimeout(
      () => setStore(({ connected }) => ({ connected })),
      Math.max(0, store.expires - Date.now() - 30000),
    );

    return () => clearTimeout(timer);
  }, [store]);

  const userId = session?.userId ?? null;
  // Stable while the account is the same, so a token refresh does not rebuild the API clients.
  const access = useMemo(
    () => ({
      signIn: client.signIn,
      signOut: client.signOut,
      disconnectShopping: client.disconnectShopping,
      connectShopping: client.connect,
      getToken: async () => (userId ? client.getToken(userId) : null),
      getShoppingToken: async (rejected?: string) =>
        userId ? client.getShoppingToken(userId, rejected) : null,
    }),
    [client, userId],
  );
  const value = useMemo(
    () => ({
      ...access,
      userId,
      isLoaded: loaded,
      shoppingConnected: store.connected,
      shoppingToken: store.token,
    }),
    [access, userId, loaded, store.connected, store.token],
  );

  if (!loaded && failedAttempt === retry)
    return (
      <View className="flex-1 justify-center gap-4 bg-background p-7">
        <Text>Couldn’t restore your session. Check your connection and try again.</Text>
        <Button onPress={() => setRetry((attempt) => attempt + 1)}>Retry</Button>
      </View>
    );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
