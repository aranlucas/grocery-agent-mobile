import { useKeepAwake } from "expo-keep-awake";
import {
  ChevronDown,
  ChevronRight,
  Circle,
  CircleCheck,
  MessageSquareText,
  ShoppingBasket,
  ShoppingCart,
  Smartphone,
  Undo2,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useShoppingTrip } from "@/components/shopping-trip-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useOnline } from "@/hooks/use-online";
import { FOOD_GROUPS, foodGroup } from "@/lib/food-groups";
import {
  checkItem,
  dismissChanges,
  hasChanges,
  type ShoppingTrip,
  type TripItem,
  tripProgress,
} from "@/lib/shopping-trip";
import { cn } from "@/lib/utils";

function KeepAwake() {
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  return null;
}

/**
 * Shopping one list, whatever it was copied from. This must work with no signal and outside the
 * router and chat providers, because it also opens before the app has a session.
 */
export function StoreMode({
  awake,
  onLeave,
  leaveLabel,
  onEdit,
}: {
  awake: boolean;
  onLeave: () => void;
  leaveLabel: string;
  onEdit?: () => void;
}) {
  const { status, trip, saveFailed, load, update } = useShoppingTrip();
  const insets = useSafeAreaInsets();
  const [lastTap, setLastTap] = useState<{ id: string; checked: boolean } | null>(null);

  if (status === "loading")
    return (
      <Screen>
        <Skeleton className="h-14 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </Screen>
    );
  if (!trip)
    return (
      <Screen contentContainerClassName="grow justify-center">
        {status === "failed" ? (
          <ErrorState
            title="Couldn’t open your shop"
            message="This phone couldn’t read the saved list."
            onRetry={() => void load()}
          />
        ) : (
          <EmptyState
            icon={<Icon as={ShoppingBasket} className="size-7 text-primary" />}
            title="No shop in progress"
            description="Open your grocery plan and choose Start shopping."
            action={{ label: leaveLabel, onPress: onLeave }}
          />
        )}
      </Screen>
    );

  const { toGet, inCart } = tripProgress(trip);
  const check = (id: string, checked: boolean) =>
    void update((current) => current && checkItem(current, id, checked));
  const tap = (item: TripItem) => {
    check(item.id, !item.checked);
    setLastTap({ id: item.id, checked: !item.checked });
  };
  const end = () => {
    void update(() => null);
    onLeave();
  };
  const undoable = lastTap && trip.items.find((item) => item.id === lastTap.id);
  const finished = toGet.length === 0;

  return (
    <View className="flex-1">
      {awake && !finished ? <KeepAwake /> : null}
      <Screen contentContainerClassName="gap-5">
        <TripHeader title={trip.title} left={toGet.length} done={inCart.length} />
        {saveFailed ? (
          <Alert
            title="Couldn’t save your ticks on this phone. Keep the app open so they aren’t lost."
            variant="destructive"
          />
        ) : null}
        {hasChanges(trip) ? (
          <ListChanges
            trip={trip}
            onDismiss={() => void update((current) => current && dismissChanges(current))}
          />
        ) : null}
        {finished ? (
          <Card className="border-success/20 bg-success-surface">
            <EmptyState
              accessibilityLiveRegion="polite"
              icon={<Icon as={CircleCheck} className="text-success" size={36} />}
              title="Everything’s in the cart"
              description="You’ve ticked off the whole list."
              action={{ label: "Finish shopping", onPress: end }}
            />
          </Card>
        ) : (
          <ItemsToGet items={toGet} onTap={tap} />
        )}
        {inCart.length ? <InTheCart items={inCart} onTap={tap} /> : null}
        <TripActions
          inCart={inCart.length}
          finished={finished}
          onEdit={onEdit}
          onLeave={onLeave}
          leaveLabel={leaveLabel}
          onEnd={end}
        />
      </Screen>
      {undoable ? (
        <View className="border-t border-border bg-card" style={{ paddingBottom: insets.bottom }}>
          <View className="w-full max-w-3xl flex-row items-center gap-3 self-center px-4 py-2 sm:px-6">
            <Text accessibilityLiveRegion="polite" className="flex-1" numberOfLines={2}>
              {undoable.name} {lastTap.checked ? "is in the cart" : "is back on the list"}
            </Text>
            <Button
              accessibilityLabel={`Undo ${undoable.name}`}
              className="self-start"
              icon={<Icon as={Undo2} className="size-5 text-primary" />}
              variant="outline"
              onPress={() => {
                check(undoable.id, !lastTap.checked);
                setLastTap(null);
              }}
            >
              Undo
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function TripHeader({ title, left, done }: { title: string; left: number; done: number }) {
  const total = left + done;
  return (
    <View className="gap-2">
      <Text variant="muted">{title}</Text>
      <Text variant="h2">{left ? `${left} left to get` : "All done"}</Text>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Shopping progress"
        accessibilityValue={{ min: 0, max: total, now: done }}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <View
          className="h-full rounded-full bg-primary"
          style={{ width: `${total ? (done / total) * 100 : 0}%` }}
        />
      </View>
      <View className="flex-row items-center gap-2">
        <Icon as={Smartphone} className="size-4 text-muted-foreground" />
        <Text className="flex-1" variant="muted">
          Ticks are saved on this phone and work without signal.
        </Text>
      </View>
    </View>
  );
}

function ListChanges({ trip, onDismiss }: { trip: ShoppingTrip; onDismiss: () => void }) {
  const { added, removed, reworded } = trip.changes;
  return (
    <Alert title="Your list changed">
      <View className="gap-2">
        {added.length ? <Text>Added: {added.join(", ")}</Text> : null}
        {removed.length ? <Text>No longer on the list: {removed.join(", ")}</Text> : null}
        {reworded.map(({ id, from, to }) => (
          <Text key={id}>
            Changed: {from} is now {to}
          </Text>
        ))}
        <Button variant="outline" onPress={onDismiss}>
          Got it
        </Button>
      </View>
    </Alert>
  );
}

function ItemsToGet({ items, onTap }: { items: TripItem[]; onTap: (item: TripItem) => void }) {
  const groups = items.map(groupOf);
  return FOOD_GROUPS.flatMap((group) => {
    const members = items.filter((_, index) => groups[index] === group);
    if (!members.length) return [];
    return [
      <View className="gap-2" key={group}>
        <Text variant="h4">{group}</Text>
        <ItemCard items={members} onTap={onTap} />
      </View>,
    ];
  });
}

/** A short list entry can be vague where its matched product is not. */
function groupOf(item: TripItem) {
  const group = foodGroup(item.name);
  return group === "Other" ? foodGroup(item.detail) : group;
}

function InTheCart({ items, onTap }: { items: TripItem[]; onTap: (item: TripItem) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        className="min-h-14 flex-row items-center gap-3 rounded-lg active:bg-muted"
        onPress={() => setOpen(!open)}
      >
        <Icon as={ShoppingCart} className="size-5 text-primary" />
        <Text className="flex-1" variant="h4">
          In the cart ({items.length})
        </Text>
        <Icon as={open ? ChevronDown : ChevronRight} className="size-5 text-muted-foreground" />
      </Pressable>
      {open ? <ItemCard items={items} onTap={onTap} /> : null}
    </View>
  );
}

function ItemCard({ items, onTap }: { items: TripItem[]; onTap: (item: TripItem) => void }) {
  return (
    <Card className="overflow-hidden p-0">
      {items.map((item, index) => {
        const detail = [item.offList ? "No longer on the list" : null, item.detail]
          .filter(Boolean)
          .join(" · ");
        return (
          <View key={item.id}>
            {index > 0 ? <Separator className="ms-16 w-auto" /> : null}
            <Pressable
              accessibilityLabel={detail ? `${item.name}. ${detail}` : item.name}
              accessibilityRole="checkbox"
              aria-checked={item.checked}
              className="min-h-18 flex-row items-center gap-4 px-4 py-3 active:bg-muted"
              onPress={() => onTap(item)}
            >
              <Icon
                as={item.checked ? CircleCheck : Circle}
                size={32}
                className={item.checked ? "text-primary" : "text-muted-foreground"}
              />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  className={cn(
                    "text-xl leading-7 font-semibold",
                    item.checked && "text-muted-foreground line-through",
                  )}
                >
                  {item.name}
                </Text>
                {detail ? <Text variant="muted">{detail}</Text> : null}
              </View>
            </Pressable>
          </View>
        );
      })}
    </Card>
  );
}

function TripActions({
  inCart,
  finished,
  onEdit,
  onLeave,
  leaveLabel,
  onEnd,
}: {
  inCart: number;
  finished: boolean;
  onEdit?: () => void;
  onLeave: () => void;
  leaveLabel: string;
  onEnd: () => void;
}) {
  const online = useOnline();
  const [ending, setEnding] = useState(false);
  return (
    <View className="gap-2">
      {onEdit ? (
        <>
          <Button
            disabled={!online}
            icon={<Icon as={MessageSquareText} className="size-5 text-primary" />}
            variant="outline"
            onPress={onEdit}
          >
            Change the list in chat
          </Button>
          {online ? null : (
            <Text className="text-center" variant="muted">
              You’re offline. Changing the list needs a connection.
            </Text>
          )}
        </>
      ) : (
        <Button variant="outline" onPress={onLeave}>
          {leaveLabel}
        </Button>
      )}
      {finished ? null : (
        <Button variant="ghost" onPress={() => (inCart ? setEnding(true) : onEnd())}>
          End this shop
        </Button>
      )}
      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        title="End this shop?"
        description={`This clears ${inCart} ticked ${inCart === 1 ? "item" : "items"} from this phone. Your grocery plan stays in chat.`}
        cancelLabel="Keep shopping"
        confirmLabel="End shop"
        onConfirm={onEnd}
      />
    </View>
  );
}
