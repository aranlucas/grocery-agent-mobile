import { useIsFocused, useRouter } from "expo-router";
import { useGroceryAgent } from "@/components/grocery-agent-provider";
import { useShoppingTrip } from "@/components/shopping-trip-provider";
import { StoreMode } from "@/components/store-mode";
import { planSource } from "@/lib/shopping-trip";

export default function ShopScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const { activeThreadId } = useGroceryAgent();
  const { trip } = useShoppingTrip();
  // Only the chat this list came from can change it.
  const editable = trip?.source === planSource(activeThreadId);
  return (
    <StoreMode
      awake={focused}
      onEdit={editable ? () => router.push("/chat") : undefined}
      onLeave={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      leaveLabel="Go back"
    />
  );
}
