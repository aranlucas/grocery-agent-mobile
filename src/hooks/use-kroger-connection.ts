import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/shared-auth";
import { readableError } from "@/lib/auth";

export function useKrogerConnection() {
  const { shoppingToken, connectShopping } = useAuth();
  const action = useMutation({ mutationFn: connectShopping, retry: false });
  async function connect() {
    try {
      await action.mutateAsync();
      return true;
    } catch {
      return false;
    }
  }
  return {
    connected: Boolean(shoppingToken),
    isLoading: action.isPending,
    connecting: action.isPending,
    reconnecting: action.isPending && Boolean(shoppingToken),
    error: action.error ? readableError(action.error) : "",
    clearError: action.reset,
    connect,
    reconnect: connect,
  };
}
