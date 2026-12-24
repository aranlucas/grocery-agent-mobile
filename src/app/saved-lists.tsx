import type { GroceryListSummary } from "@/lib/grocery-api";
import { useRouter } from "expo-router";
import { ListChecks } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { ConnectRequired } from "@/components/connect-required";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CollectionToolbar } from "@/components/ui/collection-toolbar";
import type { SavedResource, CollectionScope, CollectionSort } from "@/lib/collection";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icon";
import { NavigationRow } from "@/components/ui/navigation-row";
import { RefreshControl } from "@/components/ui/refresh-control";
import { Screen } from "@/components/ui/screen";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useSavedResources } from "@/hooks/use-saved-resources";
import { filterCollection, updatedLabel } from "@/lib/collection";
import { groceryQueryKeys } from "@/lib/query-keys";

export default function SavedListsScreen() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<CollectionScope>("all");
  const [sort, setSort] = useState<CollectionSort>("recent");
  const {
    resources: lists,
    queryError,
    loading,
    refreshing,
    refresh,
    connected,
    households,
  } = useSavedResources({
    queryKey: groceryQueryKeys.lists,
    load: (api, householdId) => api.listLists(householdId),
  });
  const filtered = filterCollection(lists, search, scope, sort);
  if (!connected && !lists.length)
    return (
      <Screen contentContainerClassName="grow justify-center">
        <ConnectRequired
          title="Connect to see your saved lists"
          description="Your saved lists are kept with your Kroger connection."
        />
      </Screen>
    );
  return (
    <Screen
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <Text variant="muted">Your saved lists, ready for the next shop.</Text>
      {!connected ? (
        <ConnectRequired inline title="Connect Kroger again to update your lists." />
      ) : null}
      {lists.length > 0 ? (
        <CollectionToolbar
          search={search}
          onSearch={setSearch}
          scope={scope}
          onScope={households.length ? setScope : undefined}
          sort={sort}
          onSort={setSort}
          placeholder="Search saved lists"
        />
      ) : null}
      {connected && queryError instanceof Error ? (
        <ErrorState
          inline={lists.length > 0}
          title="Couldn’t load your lists"
          message={queryError.message}
          onRetry={() => void refresh()}
        />
      ) : null}
      <SavedListResults
        filtered={filtered}
        hasResources={lists.length > 0}
        loading={loading}
        queryError={queryError}
        clearFilters={() => {
          setSearch("");
          setScope("all");
        }}
      />
      {lists.length ? (
        <Button onPress={() => router.push("/chat")} variant="outline">
          Plan another list
        </Button>
      ) : null}
    </Screen>
  );
}

function SavedListResults({
  filtered,
  hasResources,
  loading,
  queryError,
  clearFilters,
}: {
  filtered: SavedResource<GroceryListSummary>[];
  hasResources: boolean;
  loading: boolean;
  queryError: unknown;
  clearFilters: () => void;
}) {
  const router = useRouter();
  if (loading && !hasResources)
    return (
      <View
        accessibilityLabel="Loading saved lists"
        accessibilityRole="progressbar"
        className="gap-3"
      >
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </View>
    );
  if (filtered.length)
    return (
      <>
        <Text variant="muted" accessibilityLiveRegion="polite">
          {filtered.length} {filtered.length === 1 ? "list" : "lists"}
        </Text>
        <Card className="overflow-hidden p-0">
          {filtered.map(({ resource: list, location }, index) => (
            <View key={list.id}>
              {index > 0 ? <Separator className="ms-17" /> : null}
              <NavigationRow
                icon={ListChecks}
                title={list.title}
                description={`${list.household_id ? `${location} · ` : ""}${list.item_count} ${list.item_count === 1 ? "item" : "items"} · ${updatedLabel(list.updated_at)}`}
                onPress={() =>
                  router.push({ pathname: "/saved-list", params: { listId: list.id } })
                }
              />
            </View>
          ))}
        </Card>
      </>
    );
  if (hasResources)
    return (
      <EmptyState
        title="No matching lists"
        description="Try a different name or show all your lists."
        action={{
          label: "Clear filters",
          onPress: clearFilters,
        }}
      />
    );
  if (queryError) return null;
  return (
    <EmptyState
      icon={<Icon as={ListChecks} className="size-7 text-primary" />}
      title="Keep a list for next time"
      description="Plan in chat, then save your grocery list. You can edit it and check items off as you shop."
      action={{ label: "Plan a grocery list", onPress: () => router.push("/chat") }}
    />
  );
}
