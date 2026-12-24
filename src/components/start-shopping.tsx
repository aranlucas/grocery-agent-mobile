import { useRouter } from "expo-router";
import { ShoppingBasket } from "lucide-react-native";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useGroceryAgent } from "@/components/grocery-agent-provider";
import { useShoppingTrip } from "@/components/shopping-trip-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icon";
import { useGroceryState } from "@/hooks/use-grocery-agent";
import { planList, startTrip, tripProgress } from "@/lib/shopping-trip";

export function StartShopping() {
  const router = useRouter();
  const state = useGroceryState();
  const { activeThreadId, isRunning } = useGroceryAgent();
  const { status, trip, load, update } = useShoppingTrip();
  const [replacing, setReplacing] = useState(false);
  const list = planList(state, activeThreadId);
  if (!list.items.length) return null;
  if (status === "failed")
    return (
      <ErrorState
        inline
        message="Couldn’t check this phone for a shop in progress."
        onRetry={() => void load()}
      />
    );

  const inCart = trip ? tripProgress(trip).inCart.length : 0;
  const shopping = trip?.source === list.source;
  const start = () => {
    void update(() => startTrip(list));
    router.push("/shop");
  };
  return (
    <>
      <Button
        disabled={status !== "ready" || (isRunning && !shopping)}
        icon={<Icon as={ShoppingBasket} className="size-5 text-primary-foreground" />}
        size="lg"
        onPress={() => {
          if (shopping) router.push("/shop");
          else if (inCart) setReplacing(true);
          else start();
        }}
      >
        {shopping ? "Continue shopping" : "Start shopping"}
      </Button>
      <ConfirmDialog
        open={replacing}
        onOpenChange={setReplacing}
        title="Start a new shop?"
        description={`You’re still shopping “${trip?.title}” with ${inCart} ${inCart === 1 ? "item" : "items"} in the cart. Starting this list clears it.`}
        cancelLabel="Keep the current shop"
        confirmLabel="Start new shop"
        onConfirm={start}
      />
    </>
  );
}
