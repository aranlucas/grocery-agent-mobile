import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { createTripStore, type TripStore } from "@/lib/trip-store";

const Context = createContext<TripStore | null>(null);

export function ShoppingTripProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const store = useMemo(() => createTripStore(userId), [userId]);
  useEffect(() => {
    void store.load();
  }, [store]);
  return <Context value={store}>{children}</Context>;
}

export function useShoppingTrip() {
  const store = useContext(Context);
  if (!store) throw new Error("useShoppingTrip must be used within ShoppingTripProvider");
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return { ...state, load: store.load, update: store.update };
}
