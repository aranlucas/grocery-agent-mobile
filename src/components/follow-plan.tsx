import { useEffect } from "react";
import { useGroceryAgent } from "@/components/grocery-agent-provider";
import { useShoppingTrip } from "@/components/shopping-trip-provider";
import { useGroceryState } from "@/hooks/use-grocery-agent";
import { followList, planList } from "@/lib/shopping-trip";

/** Brings finished changes to the chat's list into the shop that was started from it. */
export function FollowPlan() {
  const state = useGroceryState();
  const { activeThreadId, isRunning } = useGroceryAgent();
  const { status, update } = useShoppingTrip();
  useEffect(() => {
    // The agent rewrites its list in steps while it runs, and a failed run is rolled back.
    if (isRunning || status !== "ready") return;
    void update((trip) => trip && followList(trip, planList(state, activeThreadId)));
  }, [activeThreadId, isRunning, state, status, update]);
  return null;
}
