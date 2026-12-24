import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HouseholdsUnavailable } from "@/components/feature-unavailable";
import { features } from "@/lib/features";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronRight, Home, Users, Share2 } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { FormInput } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { RefreshControl } from "@/components/ui/refresh-control";
import { Screen } from "@/components/ui/screen";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useSubmitForm } from "@/hooks/use-submit-form";
import { useHouseholdApi } from "@/hooks/use-household-api";
import { type Household, type HouseholdInvite } from "@/lib/grocery-api";
import { groceryQueryKeys } from "@/lib/query-keys";

type CreateHouseholdForm = { name: string };
type JoinHouseholdForm = { inviteCode: string };

function useHouseholdMembership() {
  const { api, userId } = useHouseholdApi();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => groceryQueryKeys.households(userId), [userId]);
  const [isFocused, setIsFocused] = useState(false);
  const [createdInvites, setCreatedInvites] = useState<Record<string, HouseholdInvite>>({});
  const createForm = useSubmitForm<CreateHouseholdForm>({
    defaultValues: { name: "" },
    mode: "onChange",
  });
  const joinForm = useSubmitForm<JoinHouseholdForm>({
    defaultValues: { inviteCode: "" },
    mode: "onChange",
  });

  const householdsQuery = useQuery({
    queryKey,
    queryFn: api.listHouseholds,
    enabled: isFocused && Boolean(userId),
  });

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );

  const createHousehold = useMutation({
    mutationFn: api.createHousehold,
    onSuccess: async () => {
      createForm.reset();
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const joinHousehold = useMutation({
    mutationFn: api.joinHousehold,
    onSuccess: async () => {
      joinForm.reset();
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const createInvite = useMutation({
    mutationFn: (householdId: string) => api.createInvite(householdId),
    onSuccess: (invite, householdId) => {
      setCreatedInvites((current) => ({ ...current, [householdId]: invite }));
    },
  });

  const submitCreateHousehold = createForm.handleSubmit(async ({ name }) => {
    const nextName = name.trim();
    if (!nextName || createHousehold.isPending) return;
    try {
      await createHousehold.mutateAsync(nextName);
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });

  const submitJoinHousehold = joinForm.handleSubmit(async ({ inviteCode }) => {
    const code = inviteCode.trim().toUpperCase();
    if (!code || joinHousehold.isPending) return;
    try {
      await joinHousehold.mutateAsync(code);
    } catch {
      // Mutation state displays the error; retain the input for retry.
    }
  });

  const households = householdsQuery.data ?? [];
  const mutationError = createHousehold.error ?? joinHousehold.error ?? createInvite.error;
  const error = householdsQuery.error ?? mutationError;
  const errorMessage = error instanceof Error ? error.message : error ? "The request failed." : "";
  const busy =
    createForm.formState.isSubmitting || createHousehold.isPending
      ? "create"
      : joinForm.formState.isSubmitting || joinHousehold.isPending
        ? "join"
        : createInvite.isPending
          ? `invite:${createInvite.variables}`
          : "";

  return {
    householdsQuery,
    households,
    createdInvites,
    createInvite,
    mutationError,
    errorMessage,
    createHousehold,
    joinHousehold,
    busy,
    createForm,
    joinForm,
    submitCreateHousehold,
    submitJoinHousehold,
  };
}

export default features.households ? HouseholdsScreen : HouseholdsUnavailable;

function HouseholdsScreen() {
  const [formMode, setFormMode] = useState<"create" | "join">("create");
  const [inviteError, setInviteError] = useState("");
  const membership = useHouseholdMembership();
  const {
    householdsQuery,
    households,
    mutationError,
    errorMessage,
    createHousehold,
    joinHousehold,
    busy,
    createForm,
    joinForm,
    submitCreateHousehold,
    submitJoinHousehold,
  } = membership;
  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={householdsQuery.isRefetching}
          onRefresh={() => void householdsQuery.refetch()}
        />
      }
    >
      <View className="flex-row items-center justify-between px-1 pt-1">
        <Text variant="h4">Your households</Text>
        <Badge variant="outline">{String(households.length)}</Badge>
      </View>

      <HouseholdCards membership={membership} setInviteError={setInviteError} />

      {mutationError || (households.length > 0 && errorMessage) ? (
        <Alert title={errorMessage} variant="destructive" />
      ) : null}
      {inviteError ? <Alert title={inviteError} variant="destructive" /> : null}
      {createHousehold.isSuccess ? (
        <Alert title={`${createHousehold.data.name} is ready`} variant="success" />
      ) : joinHousehold.isSuccess ? (
        <Alert title={`You joined ${joinHousehold.data.name}`} variant="success" />
      ) : null}

      <Text variant="h4">Add a household</Text>
      <View
        className="flex-row flex-wrap gap-2"
        accessibilityRole="radiogroup"
        accessibilityLabel="Add a household"
      >
        <Chip
          accessibilityRole="radio"
          accessibilityState={{ checked: formMode === "create" }}
          selected={formMode === "create"}
          onPress={() => setFormMode("create")}
        >
          Create new
        </Chip>
        <Chip
          accessibilityRole="radio"
          accessibilityState={{ checked: formMode === "join" }}
          selected={formMode === "join"}
          onPress={() => setFormMode("join")}
        >
          Join with a code
        </Chip>
      </View>
      {formMode === "create" ? (
        <Card>
          <CardHeader className="flex-row items-center gap-3 pb-0">
            <View className="size-11 items-center justify-center rounded-2xl bg-muted">
              <Icon as={Home} className="size-5 text-primary" />
            </View>
            <View className="flex-1 gap-0.5">
              <CardTitle>Create a household</CardTitle>
              <CardDescription>
                Keep one grocery list in sync with the people at home.
              </CardDescription>
            </View>
          </CardHeader>
          <CardContent>
            <FormInput
              disabled={createForm.formState.isSubmitting}
              control={createForm.control}
              label="Household name"
              name="name"
              rules={{
                validate: (value) => value.trim().length > 0 || "Enter a household name.",
              }}
              autoCapitalize="words"
              onSubmitEditing={() => void submitCreateHousehold()}
              placeholder="Household name"
              returnKeyType="done"
            />
          </CardContent>
          <CardFooter className="pt-0">
            <Button
              className="flex-1"
              disabled={!createForm.formState.isValid}
              loading={busy === "create"}
              size="lg"
              variant="secondary"
              onPress={() => void submitCreateHousehold()}
            >
              Create household
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex-row items-center gap-3 pb-0">
            <View className="size-11 items-center justify-center rounded-2xl bg-muted">
              <Icon as={Users} className="size-5 text-primary" />
            </View>
            <View className="flex-1 gap-0.5">
              <CardTitle>Join with an invite</CardTitle>
              <CardDescription>
                Paste the eight-character code from a household owner.
              </CardDescription>
            </View>
          </CardHeader>
          <CardContent>
            <FormInput
              disabled={joinForm.formState.isSubmitting}
              control={joinForm.control}
              label="Invite code"
              name="inviteCode"
              rules={{
                validate: (value) =>
                  value.trim().length === 8 || "Enter the eight-character invite code.",
              }}
              maxLength={8}
              autoCapitalize="characters"
              autoCorrect={false}
              onSubmitEditing={() => void submitJoinHousehold()}
              placeholder="ABCDEFGH"
              returnKeyType="done"
            />
          </CardContent>
          <CardFooter className="pt-0">
            <Button
              className="flex-1"
              disabled={!joinForm.formState.isValid}
              loading={busy === "join"}
              size="lg"
              variant="secondary"
              onPress={() => void submitJoinHousehold()}
            >
              {busy === "join" ? "Joining…" : "Join household"}
            </Button>
          </CardFooter>
        </Card>
      )}
    </Screen>
  );
}

function HouseholdCard({
  household,
  invite,
  creating,
  disabled,
  onCreate,
  setInviteError,
}: {
  household: Household;
  invite?: HouseholdInvite;
  creating: boolean;
  disabled: boolean;
  onCreate: () => void;
  setInviteError: (error: string) => void;
}) {
  const router = useRouter();
  return (
    <Card>
      <CardHeader>
        <Pressable
          accessibilityHint="Shows this household’s shared grocery list"
          accessibilityLabel={`Open ${household.name} shared list`}
          accessibilityRole="button"
          className="min-h-14 flex-row items-center gap-3 active:opacity-70"
          onPress={() =>
            router.push({
              pathname: "/shared-list",
              params: {
                householdId: household.id,
                householdName: household.name,
              },
            })
          }
        >
          <View className="flex-1 gap-0.5">
            <CardTitle selectable>{household.name}</CardTitle>
            <CardDescription className="capitalize">
              {household.role === "owner" ? "Owner" : "Member"}
            </CardDescription>
          </View>
          <Icon as={ChevronRight} className="size-5 text-muted-foreground" />
        </Pressable>
      </CardHeader>
      {household.role === "owner" ? (
        <CardContent className="pt-0">
          {invite ? (
            <View className="gap-3 rounded-2xl bg-muted p-3">
              <Icon as={Users} className="size-5 text-primary" />
              <View className="flex-1 gap-0.5">
                <Text variant="muted">Invite code</Text>
                <Text className="tracking-widest" selectable variant="large">
                  {invite.code}
                </Text>
              </View>
              <Button
                variant="outline"
                icon={<Icon as={Share2} className="size-4 text-primary" />}
                onPress={() => {
                  setInviteError("");
                  void Share.share({
                    message: `Join ${household.name} in Grocery Agent with invite code ${invite.code}.`,
                  }).catch(() =>
                    setInviteError(
                      "Couldn’t open sharing. You can select and copy the code above.",
                    ),
                  );
                }}
              >
                Share invite code
              </Button>
              <Text variant="muted">
                Expires{" "}
                {new Date(
                  invite.expires_at < 1e12 ? invite.expires_at * 1000 : invite.expires_at,
                ).toLocaleDateString()}
              </Text>
            </View>
          ) : (
            <Button
              disabled={disabled}
              loading={creating}
              size="lg"
              variant="secondary"
              onPress={onCreate}
            >
              {creating ? "Creating invite…" : "Create invite code"}
            </Button>
          )}
        </CardContent>
      ) : null}
    </Card>
  );
}

function HouseholdCards({
  membership,
  setInviteError,
}: {
  membership: ReturnType<typeof useHouseholdMembership>;
  setInviteError: (error: string) => void;
}) {
  const { householdsQuery, households, createdInvites, createInvite, busy } = membership;
  if (householdsQuery.fetchStatus === "paused" && !households.length)
    return (
      <ErrorState
        title="You’re offline"
        message="Reconnect to load your households."
        onRetry={() => void householdsQuery.refetch()}
      />
    );
  if (householdsQuery.isPending)
    return (
      <View
        accessibilityLabel="Loading households"
        accessibilityRole="progressbar"
        className="gap-3"
      >
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </View>
    );
  if (householdsQuery.error && households.length === 0)
    return (
      <ErrorState
        title="Couldn’t load your households"
        message={
          householdsQuery.error instanceof Error
            ? householdsQuery.error.message
            : "Check your connection and try again."
        }
        onRetry={() => void householdsQuery.refetch()}
      />
    );
  if (households.length === 0)
    return (
      <Card>
        <CardContent>
          <EmptyState
            className="p-0"
            description="Create one below or join with an invite code."
            icon={<Icon as={Users} className="size-7 text-primary" />}
            title="No shared households yet"
          />
        </CardContent>
      </Card>
    );
  return households.map((household) => (
    <HouseholdCard
      key={household.id}
      household={household}
      invite={createdInvites[household.id]}
      creating={busy === `invite:${household.id}`}
      disabled={createInvite.isPending}
      onCreate={() => createInvite.mutate(household.id)}
      setInviteError={setInviteError}
    />
  ));
}
