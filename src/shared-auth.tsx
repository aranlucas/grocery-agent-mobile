import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { AuthRequest, CodeChallengeMethod } from "expo-auth-session";
import Constants from "expo-constants";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createSession, type Options, type Session } from "./session-client";

export type { TokenCache } from "./session-client";

type AuthState = ReturnType<typeof createSession> & {
  userId: string | null;
  isLoaded: boolean;
  shoppingToken?: string;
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
  const [store, setStore] = useState<{ token: string; expires: number }>();
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [failedAttempt, setFailedAttempt] = useState<number>();

  const [client] = useState(() =>
    createSession(
      options,
      (next) => {
        if (!next) setStore(undefined);
        setSession(next);
      },
      Constants.expoConfig?.scheme,
      (config) => new AuthRequest({ ...config, codeChallengeMethod: CodeChallengeMethod.S256 }),
      fetch,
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
      () => {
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
    if (!store) return undefined;

    const timer = setTimeout(
      () => setStore(undefined),
      Math.max(0, store.expires - Date.now() - 30000),
    );

    return () => clearTimeout(timer);
  }, [store]);

  const value = useMemo(
    () => ({
      ...client,
      getToken: () => (session?.userId ? client.getToken(session.userId) : Promise.resolve(null)),
      userId: session?.userId ?? null,
      isLoaded: loaded,
      shoppingToken: store?.token,
      connectShopping: async () => setStore(await client.connect()),
    }),
    [client, session, loaded, store?.token],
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
