import NetInfo from "@react-native-community/netinfo";
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { AppState } from "react-native";
import { GroceryError } from "@/lib/grocery-api";

function updateFocus(status: string) {
  focusManager.setFocused(status === "active");
}

function createGroceryQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Only a lost connection or a server fault can go away by asking again.
        retry: (failures, error) =>
          failures < 2 &&
          (!(error instanceof GroceryError) || ["offline", "failed"].includes(error.kind)),
      },
    },
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createGroceryQueryClient);

  useEffect(() => {
    if (process.env.EXPO_OS === "web") return;

    updateFocus(AppState.currentState ?? "active");
    const appStateSubscription = AppState.addEventListener("change", updateFocus);
    onlineManager.setEventListener((setOnline) =>
      NetInfo.addEventListener((state) => {
        setOnline(state.isConnected === true && state.isInternetReachable !== false);
      }),
    );

    return () => {
      appStateSubscription.remove();
      onlineManager.setEventListener(() => () => undefined);
    };
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
