import { useAuth } from "@/shared-auth";
import { CopilotKitProvider } from "@copilotkit/react-native/headless";
import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GroceryAgentProvider } from "@/components/grocery-agent-provider";
import { useShoppingTrip } from "@/components/shopping-trip-provider";
import { StoreMode } from "@/components/store-mode";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { readableError } from "@/lib/auth";
import { groceryQueryKeys } from "@/lib/query-keys";

const EMPTY_HEADERS: Record<string, string> = {};

type CopilotProviderError = Parameters<
  NonNullable<ComponentProps<typeof CopilotKitProvider>["onError"]>
>[0];

function isCancellationError({ error, context }: CopilotProviderError) {
  const event =
    typeof context.event === "object" && context.event !== null
      ? (context.event as Record<string, unknown>)
      : null;

  return (
    error.name === "AbortError" ||
    event?.code === "canceled" ||
    event?.code === "cancelled" ||
    /\bcancell?ed\b/i.test(error.message)
  );
}

function handleCopilotError(event: CopilotProviderError) {
  // Stopping a run and reconnecting after an app reload both emit RUN_ERROR
  // with a cancellation code. These are lifecycle signals, not user-facing
  // failures, and the operation-level subscriber already handles real errors.
  if (isCancellationError(event)) return;
  console.error(`[CopilotKit] Error (${event.code}):`, event.error, event.context);
}

export function GroceryCopilotSession({
  runtimeUrl,
  children,
}: {
  runtimeUrl: string;
  children: ReactNode;
}) {
  const { getToken, getShoppingToken, isLoaded, userId, shoppingToken } = useAuth();
  const session = useQuery({
    queryKey: groceryQueryKeys.copilotSession(userId),
    queryFn: async () => {
      if (!userId) throw new Error("Your session has expired. Please sign in again.");
      const token = await getToken();
      if (!token) throw new Error("We could not refresh your session. Please sign in again.");
      // Renews `shoppingToken` for the next chat request. Chat works without a connected store.
      void getShoppingToken().catch(() => {});
      return { token, userId };
    },
    enabled: isLoaded,
    retry: false,
    staleTime: 20_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    gcTime: 0,
  });

  const headers = useMemo<Record<string, string>>(() => {
    if (!session.data) return EMPTY_HEADERS;
    return {
      ...(shoppingToken ? { "X-Kroger-Access-Token": shoppingToken } : {}),
      Authorization: `Bearer ${session.data.token}`,
    };
  }, [session.data, shoppingToken]);

  // The rest of the app needs a session. A shop saved on this device does not, and it stays
  // open when the session arrives so nobody loses their place in the store.
  const { trip } = useShoppingTrip();
  const insets = useSafeAreaInsets();
  const [shopping, setShopping] = useState(false);
  if (shopping && trip)
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <StoreMode awake onLeave={() => setShopping(false)} leaveLabel="Leave shopping" />
      </View>
    );
  const keepShopping = trip ? (
    <Button size="lg" onPress={() => setShopping(true)}>
      Keep shopping
    </Button>
  ) : null;

  if (!isLoaded || (session.isPending && session.fetchStatus !== "paused")) {
    return (
      <View
        accessibilityLabel="Loading Grocery Agent"
        accessibilityRole="progressbar"
        className="flex-1 items-center justify-center gap-3 bg-background p-7"
      >
        <Spinner size="lg" />
        <Text variant="muted">Loading Grocery Agent…</Text>
        {keepShopping}
      </View>
    );
  }

  if (!session.data) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-7">
        <Alert
          title={
            session.isError
              ? readableError(session.error)
              : "You’re offline. Reconnect to open Grocery Agent."
          }
          variant="destructive"
        />
        {keepShopping}
        <Button size="lg" variant="secondary" onPress={() => void session.refetch()}>
          Try again
        </Button>
      </View>
    );
  }

  return (
    <CopilotKitProvider
      runtimeUrl={runtimeUrl}
      headers={headers}
      onError={handleCopilotError}
      useSingleEndpoint={false}
    >
      <GroceryAgentProvider>{children}</GroceryAgentProvider>
    </CopilotKitProvider>
  );
}
