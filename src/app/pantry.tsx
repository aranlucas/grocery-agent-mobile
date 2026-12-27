import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Refrigerator, Trash2, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ConnectRequired } from "@/components/connect-required";
import { Alert } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FormInput } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { RefreshControl } from "@/components/ui/refresh-control";
import { Screen } from "@/components/ui/screen";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useHouseholdApi } from "@/hooks/use-household-api";
import { useSubmitForm } from "@/hooks/use-submit-form";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import type { PantryItem } from "@/lib/grocery-api";
import { groceryQueryKeys } from "@/lib/query-keys";
import { cn, parseQuantity } from "@/lib/utils";

type AddPantryItemForm = { name: string; quantity: string };
type PantryEdit =
  | { type: "add"; name: string; quantity: number }
  | { type: "quantity"; name: string; quantity: number }
  | { type: "remove"; name: string };

function usePantry() {
  const { api, userId, connected } = useHouseholdApi();
  const queryClient = useQueryClient();
  const queryKey = groceryQueryKeys.pantry(userId);
  const mutationKey = ["edit-grocery-pantry", userId];
  const pantryQuery = useQuery({
    queryKey,
    queryFn: api.listPantry,
    enabled: Boolean(userId) && connected,
  });
  const edit = useMutation({
    mutationKey,
    mutationFn: (change: PantryEdit) => {
      switch (change.type) {
        case "add":
          return api.addPantryItem(change.name, change.quantity);
        case "quantity":
          return api.setPantryQuantity(change.name, change.quantity);
        case "remove":
          return api.removePantryItem(change.name);
      }
    },
    onSuccess: async (items) => {
      // A read that started before the edit must not bring the old pantry back.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<PantryItem[]>(queryKey, items);
    },
  });
  // Counts edits from an earlier visit to this screen too.
  const busy = useIsMutating({ mutationKey }) > 0;
  return { pantryQuery, edit, busy, connected };
}

export default function PantryScreen() {
  const { pantryQuery, edit, busy, connected } = usePantry();
  const [removing, setRemoving] = useState<string | null>(null);
  const items = pantryQuery.data;
  const editError = edit.error instanceof Error ? edit.error.message : "";

  if (!connected && !items)
    return (
      <Screen contentContainerClassName="grow justify-center">
        <ConnectRequired
          title="Connect to see your pantry"
          description="Your pantry is kept with your Kroger connection."
        />
      </Screen>
    );

  return (
    <>
      <Screen
        refreshControl={
          <RefreshControl
            refreshing={pantryQuery.isRefetching}
            onRefresh={() => void pantryQuery.refetch()}
          />
        }
      >
        <Text variant="muted">
          What you already have at home, so you can check before you shop.
        </Text>
        {!connected ? (
          <ConnectRequired inline title="Connect Kroger again to update your pantry." />
        ) : null}
        {connected && items && pantryQuery.error ? (
          <ErrorState
            inline
            message={pantryQuery.error.message}
            onRetry={() => void pantryQuery.refetch()}
          />
        ) : null}
        <PantryItems
          pantryQuery={pantryQuery}
          busy={busy}
          onQuantity={(name, quantity) => edit.mutate({ type: "quantity", name, quantity })}
          onRemove={(name) => {
            edit.reset();
            setRemoving(name);
          }}
        />
        {items ? <AddPantryItem busy={busy} edit={edit} /> : null}
        {edit.isPaused ? (
          <Alert title="Waiting to reconnect. The pantry shows your last confirmed changes." />
        ) : null}
        {editError && removing === null ? <Alert title={editError} variant="destructive" /> : null}
      </Screen>
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        busy={busy}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Remove ${removing ?? "item"}?`}</AlertDialogTitle>
          </AlertDialogHeader>
          {editError ? <Alert title={editError} variant="destructive" /> : null}
          <AlertDialogFooter>
            <Button variant="outline" disabled={busy} onPress={() => setRemoving(null)}>
              Keep item
            </Button>
            <Button
              variant="destructive"
              loading={busy}
              onPress={() => {
                if (removing === null) return;
                edit.mutate(
                  { type: "remove", name: removing },
                  { onSuccess: () => setRemoving(null) },
                );
              }}
            >
              Remove
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function PantryItems({
  pantryQuery,
  busy,
  onQuantity,
  onRemove,
}: {
  pantryQuery: ReturnType<typeof usePantry>["pantryQuery"];
  busy: boolean;
  onQuantity: (name: string, quantity: number) => void;
  onRemove: (name: string) => void;
}) {
  const items = pantryQuery.data;
  if (!items) {
    if (pantryQuery.fetchStatus === "paused")
      return (
        <ErrorState
          title="You’re offline"
          message="Reconnect to load your pantry."
          onRetry={() => void pantryQuery.refetch()}
        />
      );
    if (pantryQuery.error)
      return (
        <ErrorState
          title="Couldn’t load your pantry"
          message={pantryQuery.error.message}
          onRetry={() => void pantryQuery.refetch()}
        />
      );
    return (
      <View accessibilityLabel="Loading pantry" accessibilityRole="progressbar" className="gap-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </View>
    );
  }
  if (!items.length)
    return (
      <EmptyState
        icon={<Icon as={Refrigerator} className="size-7 text-primary" />}
        title="Your pantry is empty"
        description="Add what you already have, such as rice or olive oil."
      />
    );
  return (
    <Card className="overflow-hidden p-0">
      <CardContent className="p-0">
        {items.map((item, index) => (
          <View key={item.name}>
            {index > 0 ? <Separator className="ms-4 w-auto" /> : null}
            <PantryRow item={item} busy={busy} onQuantity={onQuantity} onRemove={onRemove} />
          </View>
        ))}
      </CardContent>
    </Card>
  );
}

function PantryRow({
  item,
  busy,
  onQuantity,
  onRemove,
}: {
  item: PantryItem;
  busy: boolean;
  onQuantity: (name: string, quantity: number) => void;
  onRemove: (name: string) => void;
}) {
  return (
    <View className={cn("ps-4 pt-2", busy && "opacity-50")}>
      <View className="flex-row items-center">
        <Text className="min-w-0 flex-1" selectable variant="large">
          {item.name}
        </Text>
        <RowAction
          icon={Trash2}
          label={`Remove ${item.name}`}
          disabled={busy}
          onPress={() => onRemove(item.name)}
        />
      </View>
      <View className="flex-row items-center">
        <Text className="flex-1" variant="muted" accessibilityLiveRegion="polite">
          Quantity {Number(item.quantity.toFixed(2))}
        </Text>
        <RowAction
          icon={Minus}
          label={`Use one ${item.name}`}
          // The planner counts anything listed as in stock, so the last one is removed, not zeroed.
          disabled={busy || item.quantity <= 1}
          onPress={() => onQuantity(item.name, item.quantity - 1)}
        />
        <RowAction
          icon={Plus}
          label={`Add one ${item.name}`}
          disabled={busy || item.quantity + 1 > 999}
          onPress={() => onQuantity(item.name, item.quantity + 1)}
        />
      </View>
    </View>
  );
}

function RowAction({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className={cn(
        "min-h-14 min-w-14 items-center justify-center active:opacity-60",
        disabled && "opacity-50",
      )}
      disabled={disabled}
      onPress={onPress}
    >
      <Icon as={icon} className="size-5 text-muted-foreground" />
    </Pressable>
  );
}

function AddPantryItem({
  busy,
  edit,
}: {
  busy: boolean;
  edit: ReturnType<typeof usePantry>["edit"];
}) {
  const { control, formState, handleSubmit, reset } = useSubmitForm<AddPantryItemForm>({
    defaultValues: { name: "", quantity: "1" },
  });
  const locked = busy || formState.isSubmitting;
  useUnsavedChanges(formState.isDirty && !formState.isSubmitting, () => reset());
  const submit = handleSubmit(async ({ name, quantity }) => {
    if (busy) return;
    try {
      await edit.mutateAsync({ type: "add", name: name.trim(), quantity: parseQuantity(quantity) });
      reset();
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });
  return (
    <View className="gap-3">
      <FormInput
        control={control}
        name="name"
        label="Item"
        placeholder="Olive oil"
        disabled={locked}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        rules={{
          validate: (value) => value.trim().length > 0 || "Enter an item name.",
          maxLength: { value: 200, message: "Use 200 characters or fewer." },
        }}
      />
      <FormInput
        control={control}
        name="quantity"
        label="Quantity"
        placeholder="1"
        keyboardType="decimal-pad"
        disabled={locked}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        rules={{
          validate: (value) =>
            (parseQuantity(value) >= 1 && parseQuantity(value) <= 999) ||
            "Enter a number from 1 to 999.",
        }}
      />
      <Button
        disabled={locked}
        loading={formState.isSubmitting}
        icon={<Icon as={Plus} className="size-5 text-primary-foreground" />}
        onPress={() => void submit()}
      >
        Add to pantry
      </Button>
    </View>
  );
}
