import { listMutationOptions, type ListEdit } from "@/lib/list-mutations";
import { HouseholdsUnavailable } from "@/components/feature-unavailable";
import { features } from "@/lib/features";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ListPlus, Plus } from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { ListProgress } from "@/components/list-progress";
import { ErrorState } from "@/components/ui/error-state";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { GroceryListItemRow } from "@/components/grocery-list-item-row";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { FormInput } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { RefreshControl } from "@/components/ui/refresh-control";
import { Screen } from "@/components/ui/screen";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useSubmitForm } from "@/hooks/use-submit-form";
import { useHouseholdApi } from "@/hooks/use-household-api";
import { type GroceryList } from "@/lib/grocery-api";
import { groceryQueryKeys } from "@/lib/query-keys";
import { firstParam } from "@/lib/utils";

type CreateListForm = { title: string };
type AddItemForm = { name: string };

export default features.households ? SharedListScreen : HouseholdsUnavailable;

function SharedListScreen() {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const params = useLocalSearchParams<{
    householdId?: string | string[];
    householdName?: string | string[];
  }>();
  const householdId = firstParam(params.householdId);
  const householdName = firstParam(params.householdName) || "Household";
  const shared = useSharedLists(householdId);
  const { listsQuery, lists, activeListId, activeListQuery, activeList, setSelectedListId } =
    shared;
  const forms = useSharedListForms(householdId, shared, () => setCreateOpen(false));
  const { createList, mutateItem } = forms;
  const mutationError = createList.error ?? mutateItem.error;
  const error = listsQuery.error ?? activeListQuery.error ?? mutationError;
  const errorMessage =
    error instanceof Error ? error.message : error ? "The shared list request failed." : "";

  if (!householdId)
    return (
      <Screen>
        <ErrorState
          title="This household link is incomplete"
          message="Open a household to see its shared lists."
          onRetry={() => router.replace("/households")}
          retryLabel="Open households"
        />
      </Screen>
    );

  return (
    <>
      <Screen
        refreshControl={
          <RefreshControl
            refreshing={listsQuery.isRefetching || activeListQuery.isRefetching}
            onRefresh={() => {
              void listsQuery.refetch();
              if (activeListId) void activeListQuery.refetch();
            }}
          />
        }
      >
        <View className="gap-1">
          <Text className="font-extrabold text-primary" selectable variant="small">
            {householdName}
          </Text>
          <Text variant="muted">Changes are visible to everyone in this household.</Text>
        </View>

        <SharedListSelector
          lists={lists}
          activeListId={activeList?.id}
          onSelect={setSelectedListId}
        />
        {activeList ? (
          <>
            <SharedListItems
              activeList={activeList}
              busy={mutateItem.isPending}
              mutate={mutateItem.mutate}
            />
            <AddSharedItem forms={forms} />
            <Button
              variant="outline"
              onPress={() => setCreateOpen(true)}
              icon={<Icon as={Plus} className="size-5 text-primary" />}
            >
              Create another list
            </Button>
          </>
        ) : (
          <FirstSharedList
            householdName={householdName}
            listsQuery={listsQuery}
            loading={shared.loading}
            errorMessage={errorMessage}
            forms={forms}
          />
        )}

        {mutationError ? (
          <Alert title={errorMessage} variant="destructive" />
        ) : errorMessage && activeList ? (
          <ErrorState
            inline
            message={errorMessage}
            onRetry={() => {
              void listsQuery.refetch();
              void activeListQuery.refetch();
            }}
          />
        ) : null}
      </Screen>
      <CreateSharedListDialog open={createOpen} onOpenChange={setCreateOpen} forms={forms} />
    </>
  );
}

function useSharedLists(householdId: string) {
  const { api, userId } = useHouseholdApi();
  const queryClient = useQueryClient();
  const listsKey = groceryQueryKeys.lists(userId, householdId);
  const [isFocused, setIsFocused] = useState(false);
  const [selectedListId, setSelectedListId] = useState("");
  const listsQuery = useQuery({
    queryKey: listsKey,
    queryFn: () => api.listHouseholdLists(householdId),
    enabled: isFocused && Boolean(householdId),
  });
  const lists = listsQuery.data ?? [];
  const selectedList = lists.find((list) => list.id === selectedListId) ?? lists[0];
  const activeListId = selectedList?.id ?? "";
  const listKey = groceryQueryKeys.list(userId, activeListId);
  const activeListQuery = useQuery({
    queryKey: listKey,
    queryFn: () => api.getList(activeListId),
    enabled: isFocused && Boolean(activeListId),
  });
  const activeList = activeListQuery.data ?? selectedList ?? null;

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );

  return {
    loading: listsQuery.isPending || (Boolean(activeListId) && activeListQuery.isPending),
    api,
    userId,
    queryClient,
    listsKey,
    listsQuery,
    lists,
    activeListId,
    activeListQuery,
    activeList,
    setSelectedListId,
  };
}

function SharedListItems({
  activeList,
  busy,
  mutate,
}: {
  activeList: GroceryList;
  busy: boolean;
  mutate: (edit: ListEdit) => void;
}) {
  return (
    <Card className="overflow-hidden p-0">
      <CardHeader className="flex-row items-center justify-between gap-3 p-4">
        <View className="flex-1 gap-0.5">
          <CardTitle selectable>{activeList.title}</CardTitle>
          <ListProgress items={activeList.items} />
        </View>
        <Icon as={ListPlus} className="size-5.5 text-primary" />
      </CardHeader>
      <CardContent className="p-0">
        {activeList.items.length ? (
          activeList.items.map((item, index) => (
            <GroceryListItemRow
              key={item.id}
              busy={busy}
              item={item}
              onDelete={() =>
                mutate({
                  type: "delete",
                  listId: activeList.id,
                  version: activeList.version,
                  itemId: item.id,
                })
              }
              onToggle={(checked) =>
                mutate({
                  type: "toggle",
                  listId: activeList.id,
                  version: activeList.version,
                  itemId: item.id,
                  checked,
                })
              }
              showSeparator={index < activeList.items.length - 1}
            />
          ))
        ) : (
          <EmptyState
            className="p-4"
            description="Add the first grocery item below."
            icon={<Icon as={ListPlus} className="size-6 text-primary" />}
            title="No items yet"
          />
        )}
      </CardContent>
    </Card>
  );
}

function useSharedListForms(
  householdId: string,
  {
    api,
    userId,
    queryClient,
    listsKey,
    activeList,
    setSelectedListId,
  }: ReturnType<typeof useSharedLists>,
  close: () => void,
) {
  const createListForm = useSubmitForm<CreateListForm>({
    defaultValues: { title: "" },
    mode: "onChange",
  });
  const addItemForm = useSubmitForm<AddItemForm>({
    defaultValues: { name: "" },
    mode: "onChange",
  });

  const createList = useMutation({
    mutationFn: (title: string) => api.createList(title, householdId),
    onSuccess: (created) => {
      createListForm.reset();
      close();
      setSelectedListId(created.id);
      queryClient.setQueryData<GroceryList[]>(listsKey, (current = []) => [created, ...current]);
      queryClient.setQueryData(groceryQueryKeys.list(userId, created.id), created);
    },
  });

  const mutationOptions = listMutationOptions({ api, queryClient, userId, householdId });
  const mutateItem = useMutation({
    ...mutationOptions,
    onSuccess: async (data, mutation) => {
      if (mutation.type === "add") addItemForm.reset();
      await mutationOptions.onSuccess(data, mutation);
    },
  });

  const submitCreateList = createListForm.handleSubmit(async ({ title: inputTitle }) => {
    const title = inputTitle.trim();
    if (!title || !householdId || createList.isPending) return;
    try {
      await createList.mutateAsync(title);
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });

  const submitAddItem = addItemForm.handleSubmit(async ({ name: inputName }) => {
    const name = inputName.trim();
    if (!name || !activeList || mutateItem.isPending) return;
    try {
      await mutateItem.mutateAsync({
        type: "add",
        listId: activeList.id,
        version: activeList.version,
        name,
      });
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });

  return { createList, mutateItem, submitCreateList, submitAddItem, createListForm, addItemForm };
}

function FirstSharedList({
  householdName,
  listsQuery,
  loading,
  errorMessage,
  forms,
}: {
  householdName: string;
  listsQuery: ReturnType<typeof useSharedLists>["listsQuery"];
  loading: boolean;
  errorMessage: string;
  forms: ReturnType<typeof useSharedListForms>;
}) {
  const { createListForm, submitCreateList, createList } = forms;
  if (listsQuery.fetchStatus === "paused")
    return (
      <ErrorState
        title="You’re offline"
        message="Reconnect to load your shared lists."
        onRetry={() => void listsQuery.refetch()}
      />
    );
  if (loading)
    return (
      <View
        accessibilityLabel="Loading shared lists"
        accessibilityRole="progressbar"
        className="gap-3"
      >
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-14 w-full rounded-2xl" />
      </View>
    );
  if (listsQuery.error)
    return (
      <ErrorState
        title="Couldn’t load shared lists"
        message={errorMessage}
        onRetry={() => void listsQuery.refetch()}
      />
    );
  return (
    <Card className="p-0">
      <CardHeader className="p-5 pb-0">
        <EmptyState
          className="p-0"
          description={`Create the first list for ${householdName}.`}
          icon={<Icon as={ListPlus} className="size-7 text-primary" />}
          title="Start a shared list"
        />
      </CardHeader>
      <CardContent className="p-5">
        <FormInput
          disabled={createListForm.formState.isSubmitting}
          control={createListForm.control}
          label="List title"
          name="title"
          rules={{
            validate: (value) => value.trim().length > 0 || "Enter a list title.",
          }}
          autoCapitalize="words"
          onSubmitEditing={() => void submitCreateList()}
          placeholder={`${householdName} groceries`}
          returnKeyType="done"
        />
      </CardContent>
      <CardFooter className="p-5 pt-0">
        <Button
          className="flex-1"
          disabled={!createListForm.formState.isValid || createList.isPending}
          loading={createListForm.formState.isSubmitting || createList.isPending}
          size="lg"
          onPress={() => void submitCreateList()}
        >
          Create shared list
        </Button>
      </CardFooter>
    </Card>
  );
}

function SharedListSelector({
  lists,
  activeListId,
  onSelect,
}: {
  lists: GroceryList[];
  activeListId?: string;
  onSelect: (id: string) => void;
}) {
  if (lists.length <= 1) return null;
  return (
    <View
      accessibilityLabel="Grocery list selector"
      accessibilityRole="radiogroup"
      className="flex-row flex-wrap gap-2"
    >
      {lists.map((list) => {
        const selected = list.id === activeListId;
        return (
          <Chip
            accessibilityState={{ checked: selected }}
            accessibilityRole="radio"
            key={list.id}
            onPress={() => onSelect(list.id)}
            selected={selected}
          >
            {list.title}
          </Chip>
        );
      })}
    </View>
  );
}

function CreateSharedListDialog({
  open,
  onOpenChange,
  forms,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  forms: ReturnType<typeof useSharedListForms>;
}) {
  const { createList, createListForm, submitCreateList } = forms;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange} busy={createList.isPending}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>New shared list</AlertDialogTitle>
        </AlertDialogHeader>
        <FormInput
          disabled={createListForm.formState.isSubmitting}
          control={createListForm.control}
          name="title"
          label="List title"
          placeholder="Weekend groceries"
          rules={{ validate: (value) => value.trim().length > 0 || "Enter a list title." }}
        />
        {createList.error instanceof Error ? (
          <Alert title={createList.error.message} variant="destructive" />
        ) : null}
        <AlertDialogFooter>
          <Button
            variant="outline"
            disabled={createList.isPending}
            onPress={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button loading={createList.isPending} onPress={() => void submitCreateList()}>
            Create list
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AddSharedItem({ forms }: { forms: ReturnType<typeof useSharedListForms> }) {
  const { mutateItem, submitAddItem, addItemForm } = forms;
  const adding = mutateItem.isPending && mutateItem.variables.type === "add";
  return (
    <View className="flex-row items-start gap-2.5">
      <FormInput
        containerClassName="flex-1"
        disabled={addItemForm.formState.isSubmitting}
        control={addItemForm.control}
        name="name"
        rules={{
          validate: (value) => value.trim().length > 0 || "Enter an item name.",
        }}
        accessibilityLabel="New grocery item"
        onSubmitEditing={() => void submitAddItem()}
        placeholder="Add an item"
        returnKeyType="done"
      />
      <Button
        aria-label="Add item"
        disabled={!addItemForm.formState.isValid || mutateItem.isPending}
        icon={<Icon as={Plus} className="size-5.5 text-primary-foreground" />}
        loading={addItemForm.formState.isSubmitting || adding}
        onPress={() => void submitAddItem()}
        size="icon"
      />
    </View>
  );
}
