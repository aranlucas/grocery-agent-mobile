import { deviceKey, deviceStore } from "@/lib/device-store";
import { parseTrip, type ShoppingTrip } from "@/lib/shopping-trip";

export type TripState = {
  status: "loading" | "ready" | "failed";
  trip: ShoppingTrip | null;
  /** The last change is on screen but not on the device yet. */
  saveFailed: boolean;
};

/** One shop per account, kept on this device under that account's own key. */
export function createTripStore(userId: string) {
  const key = deviceKey("shopping-trip", userId);
  const listeners = new Set<() => void>();
  let state: TripState = { status: "loading", trip: null, saveFailed: false };
  let loading: Promise<void> | undefined;
  let saving = Promise.resolve();
  let saveQueued = false;

  function publish(patch: Partial<TripState>) {
    state = { ...state, ...patch };
    listeners.forEach((notify) => notify());
  }

  function load() {
    loading ??= deviceStore.get(key).then(
      (raw) => publish({ status: "ready", trip: parseTrip(raw) }),
      () => {
        loading = undefined;
        publish({ status: "failed" });
      },
    );
    return loading;
  }

  // Quick taps share one write, and writes never overlap, so the newest state lands last.
  function save() {
    if (saveQueued) return saving;
    saveQueued = true;
    saving = saving.then(async () => {
      saveQueued = false;
      const { trip } = state;
      try {
        await (trip ? deviceStore.set(key, JSON.stringify(trip)) : deviceStore.remove(key));
        if (state.saveFailed) publish({ saveFailed: false });
      } catch {
        publish({ saveFailed: true });
      }
    });
    return saving;
  }

  return {
    getState: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    load,
    /** Ignored until the device has been read, so an unread shop is never replaced. */
    update(change: (trip: ShoppingTrip | null) => ShoppingTrip | null) {
      if (state.status !== "ready") return Promise.resolve();
      const trip = change(state.trip);
      if (trip === state.trip) return Promise.resolve();
      publish({ trip });
      return save();
    },
  };
}

export type TripStore = ReturnType<typeof createTripStore>;
