import type { GroceryList } from "@/lib/household-api";
import { listEditFilter, listMutationOptions, type ListMutation } from "@/lib/list-mutations";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Plus, Save } from "lucide-react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { GroceryListItemRow } from "@/components/grocery-list-item-row";
import { ListProgress } from "@/components/list-progress";
import { ErrorState } from "@/components/ui/error-state";
import { RefreshControl } from "@/components/ui/refresh-control";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormInput } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useSubmitForm } from "@/hooks/use-submit-form";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useHouseholdApi } from "@/hooks/use-household-api";
import { listRecovery } from "@/lib/list-recovery";
import { groceryQueryKeys } from "@/lib/query-keys";
import { firstParam } from "@/lib/utils";

type TitleForm = { title: string };
type AddItemForm = { name: string };

export default function SavedListScreen() {
  const router = useRouter();
  const listId = firstParam(useLocalSearchParams<{ listId?: string | string[] }>().listId);
  const { api, userId } = useHouseholdApi();
  const queryClient = useQueryClient();
  const listKey = groceryQueryKeys.list(userId, listId);
  const listQuery = useQuery({
    queryKey: listKey,
    queryFn: () => api.getList(listId),
    enabled: Boolean(listId),
  });
  const {
    control,
    formState: { dirtyFields, isSubmitting },
    handleSubmit,
    reset,
    resetField,
    setValue,
  } = useSubmitForm<TitleForm>({ defaultValues: { title: "" } });
  const addItemForm = useSubmitForm<AddItemForm>({ defaultValues: { name: "" } });
  const list = listQuery.data;
  const keepDirtyValues = Object.keys(dirtyFields).length > 0;
  const hasItemDraft = Boolean(addItemForm.formState.dirtyFields.name);
  const allowNavigation = useUnsavedChanges(
    Boolean(dirtyFields.title) || (hasItemDraft && !addItemForm.formState.isSubmitting),
    () => {
      reset({ title: list?.title ?? "" });
      addItemForm.reset();
    },
  );

  useEffect(() => {
    if (list) {
      reset({ title: list.title }, { keepDirtyValues });
    }
  }, [keepDirtyValues, list, reset]);
  const mutationOptions = listMutationOptions({
    api,
    queryClient,
    userId,
    householdId: list?.household_id,
  });
  const recovery = listRecovery(queryClient, userId, listId);
  const reminder = useQuery(recovery.query);
  const review = useMutation({
    networkMode: "always",
    mutationFn: async (restore: boolean) => {
      const saved = reminder.data;
      await recovery.clear();
      if (!restore || !saved || saved === "unreadable") return;
      if (saved.action === "Add") addItemForm.setValue("name", saved.value, { shouldDirty: true });
      if (saved.action === "Rename list to") setValue("title", saved.value, { shouldDirty: true });
    },
  });
  const mutateList = useMutation({
    ...mutationOptions,
    onMutate: recovery.onMutate,
    onSettled: recovery.onSettled,
    onSuccess: async (updatedList, mutation) => {
      if (mutation.type === "title" && updatedList) {
        queryClient.setQueryData(listKey, updatedList);
        resetField("title", { defaultValue: updatedList.title });
      }
      if (mutation.type === "add") addItemForm.reset();
      await mutationOptions.onSuccess(updatedList, mutation);
      if (mutation.type === "title" && updatedList && !hasItemDraft) {
        allowNavigation(() => {
          if (router.canGoBack()) router.back();
          else router.replace("/saved-lists");
        });
      }
    },
  });
  const edits = useMutationState({ filters: listEditFilter(userId, listId) });
  const saving = edits.some((edit) => edit.status === "pending");
  const interrupted = saving ? null : reminder.data;
  const busy =
    saving || reminder.isPending || reminder.isError || Boolean(interrupted) || review.isPending;
  const reviewing =
    review.isPending ||
    !listQuery.isFetchedAfterMount ||
    !listQuery.isSuccess ||
    listQuery.fetchStatus !== "idle";
  const paused = edits.some((edit) => edit.isPaused);
  const editError = edits.at(-1)?.error;
  const saveTitle = handleSubmit(async ({ title }) => {
    if (busy) return;
    try {
      await mutateList.mutateAsync({ type: "title", listId, title: title.trim() });
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });
  const submitAddItem = addItemForm.handleSubmit(async ({ name }) => {
    if (busy) return;
    try {
      await mutateList.mutateAsync({ type: "add", listId, name: name.trim() });
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });

  if (!listId) {
    return (
      <Screen contentContainerClassName="grow justify-center">
        <ErrorState
          title="This list link is incomplete"
          message="Open the list again from your saved lists."
          onRetry={() => router.replace("/saved-lists")}
          retryLabel="Open saved lists"
        />
      </Screen>
    );
  }
  if (listQuery.fetchStatus === "paused" && !list)
    return (
      <Screen>
        <ErrorState
          title="You’re offline"
          message={
            interrupted
              ? "An edit was interrupted. Reconnect to review the saved list."
              : "Reconnect to load this list."
          }
          onRetry={() => void listQuery.refetch()}
        />
      </Screen>
    );
  if (listQuery.isPending) {
    return (
      <Screen>
        <Skeleton className="h-14 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </Screen>
    );
  }
  if (!list) {
    return (
      <Screen contentContainerClassName="grow justify-center">
        <ErrorState
          message={listQuery.error instanceof Error ? listQuery.error.message : "List not found"}
          onRetry={() => void listQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={listQuery.isRefetching}
          onRefresh={() => void listQuery.refetch()}
        />
      }
    >
      {listQuery.error instanceof Error ? (
        <ErrorState
          inline
          message={listQuery.error.message}
          onRetry={() => void listQuery.refetch()}
        />
      ) : null}
      {reminder.isError ? (
        <ErrorState
          inline
          message="Couldn’t check for interrupted edits."
          onRetry={() => void reminder.refetch()}
        />
      ) : null}
      {interrupted ? (
        <View className="gap-2">
          <Alert
            title={
              interrupted === "unreadable"
                ? "Couldn’t read the interrupted edit"
                : `Interrupted edit: ${interrupted.action} “${interrupted.value}”`
            }
          >
            <Text>Check the saved list below. This edit may already have gone through.</Text>
          </Alert>
          {listQuery.fetchStatus === "paused" ? (
            <Text>Reconnect to check the latest list.</Text>
          ) : null}
          {interrupted !== "unreadable" &&
          (interrupted.action === "Add" || interrupted.action === "Rename list to") ? (
            <Button disabled={reviewing} onPress={() => review.mutate(true)}>
              Restore draft
            </Button>
          ) : null}
          <Button disabled={reviewing} variant="outline" onPress={() => review.mutate(false)}>
            Keep saved list
          </Button>
          {review.isError ? (
            <Alert variant="destructive" title="Couldn’t clear the interrupted edit. Try again." />
          ) : null}
        </View>
      ) : null}
      {saving ? (
        <Alert
          title={
            paused
              ? "Waiting to reconnect. The list shows your last confirmed changes."
              : "Saving changes. The list shows your last confirmed changes."
          }
        />
      ) : null}
      <View className="gap-3">
        <FormInput
          disabled={busy || isSubmitting}
          accessibilityLabel="Grocery list title"
          control={control}
          label="List title"
          onSubmitEditing={() => void saveTitle()}
          returnKeyType="done"
          name="title"
          rules={{
            validate: (value) => value.trim().length > 0 || "Add a title.",
          }}
        />
        <Button
          accessibilityLabel="Save list title"
          loading={isSubmitting}
          disabled={busy || !dirtyFields.title}
          icon={<Icon as={Save} className="size-4.5 text-primary" />}
          onPress={() => void saveTitle()}
          variant="outline"
        >
          Save title
        </Button>
      </View>

      <SavedListItems list={list} busy={busy} mutate={mutateList.mutate} />
      <View className="flex-row items-center gap-2">
        <FormInput
          disabled={busy || addItemForm.formState.isSubmitting}
          accessibilityLabel="New grocery item"
          className="flex-1"
          containerClassName="flex-1"
          control={addItemForm.control}
          name="name"
          onSubmitEditing={() => void submitAddItem()}
          placeholder="Add an item"
          returnKeyType="done"
          rules={{
            validate: (value) => value.trim().length > 0 || "Add an item.",
          }}
        />
        <Button
          aria-label="Add grocery item"
          loading={addItemForm.formState.isSubmitting}
          disabled={busy}
          icon={<Icon as={Plus} className="size-5 text-primary-foreground" />}
          onPress={() => void submitAddItem()}
          size="icon"
        />
      </View>

      {editError instanceof Error ? (
        <Alert title={editError.message} variant="destructive" />
      ) : null}
      {mutateList.isSuccess && mutateList.variables.type === "title" && !dirtyFields.title ? (
        <Alert title="List title saved" variant="success" />
      ) : null}
    </Screen>
  );
}

function SavedListItems({
  list,
  busy,
  mutate,
}: {
  list: GroceryList;
  busy: boolean;
  mutate: (mutation: ListMutation & { listId: string }) => void;
}) {
  const listId = list.id;
  return (
    <Card className="overflow-hidden p-0">
      <CardHeader className="p-4">
        <CardTitle>
          {list.items.length} {list.items.length === 1 ? "item" : "items"}
        </CardTitle>
        <CardDescription>
          {list.household_id
            ? "Shared with your household. Changes save as you shop."
            : "Your personal list. Changes save as you shop."}
        </CardDescription>
        <View className="pt-3">
          <ListProgress items={list.items} />
        </View>
      </CardHeader>
      <CardContent className="p-0">
        {list.items.length ? (
          list.items.map((item, index) => (
            <GroceryListItemRow
              key={item.id}
              item={item}
              busy={busy}
              onDelete={() => mutate({ type: "delete", listId, itemId: item.id })}
              onToggle={(checked) =>
                mutate({
                  type: "toggle",
                  listId,
                  itemId: item.id,
                  checked,
                })
              }
              showSeparator={index < list.items.length - 1}
            />
          ))
        ) : (
          <Text className="p-4" variant="muted">
            No items yet. Add the first item below.
          </Text>
        )}
      </CardContent>
    </Card>
  );
}
