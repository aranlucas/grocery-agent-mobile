import { useEffect } from "react";
import { View } from "react-native";
import { useWatch } from "react-hook-form";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert } from "@/components/ui/alert";
import { Chip } from "@/components/ui/chip";
import { FormInput } from "@/components/ui/form";
import { Text } from "@/components/ui/text";
import { useKrogerConnection } from "@/hooks/use-kroger-connection";
import { useSubmitForm } from "@/hooks/use-submit-form";
import type { Household } from "@/lib/grocery-api";

export function SaveResourceDialog({
  defaultTitle,
  error,
  households,
  kind,
  onConfirm,
  onOpenChange,
  open,
}: {
  defaultTitle: string;
  error?: string;
  households: Household[];
  kind: "list" | "recipe";
  onConfirm: (title: string, householdId?: string) => Promise<unknown>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useSubmitForm<{
    title: string;
    householdId?: string;
  }>({ defaultValues: { title: defaultTitle, householdId: undefined } });
  const { connected, connect, connecting, error: connectError } = useKrogerConnection();
  const householdId = useWatch({ control, name: "householdId" });

  useEffect(() => {
    if (!open) return;
    reset({ title: defaultTitle, householdId: undefined });
  }, [defaultTitle, open, reset]);

  const resource = kind === "list" ? "grocery list" : "recipe";
  const submit = handleSubmit(async ({ title, householdId }) => {
    try {
      await onConfirm(title.trim(), householdId);
    } catch {
      // The caller's mutation error is rendered below; preserve the draft for retry.
    }
  });
  return (
    <AlertDialog busy={isSubmitting || connecting} onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Save {resource}</AlertDialogTitle>
          <AlertDialogDescription>
            {!connected
              ? "Connect Kroger to keep your saved lists. You only need to do this once."
              : households.length
                ? "Keep it personal or make it available to everyone in one of your households."
                : "Find it later in Saved lists."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <View className="gap-3">
          <FormInput
            accessibilityLabel={`${kind === "list" ? "List" : "Recipe"} title`}
            autoCapitalize="sentences"
            control={control}
            label={kind === "list" ? "List title" : "Recipe title"}
            disabled={isSubmitting}
            name="title"
            placeholder={kind === "list" ? "Weekly groceries" : "Recipe title"}
            rules={{
              validate: (value) => value.trim().length > 0 || "Add a title.",
            }}
          />
          {households.length ? (
            <View className="gap-2">
              <Text className="font-semibold" variant="small">
                Save to
              </Text>
              <View
                accessibilityLabel="Save to"
                accessibilityRole="radiogroup"
                className="flex-row flex-wrap gap-2"
              >
                <Chip
                  disabled={isSubmitting}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: !householdId }}
                  onPress={() => setValue("householdId", undefined)}
                  selected={!householdId}
                >
                  Personal
                </Chip>
                {households.map((household) => (
                  <Chip
                    key={household.id}
                    disabled={isSubmitting}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: householdId === household.id }}
                    onPress={() => setValue("householdId", household.id)}
                    selected={householdId === household.id}
                  >
                    {household.name}
                  </Chip>
                ))}
              </View>
            </View>
          ) : null}
          {connected && error ? <Alert title={error} variant="destructive" /> : null}
          {!connected && connectError ? <Alert title={connectError} variant="destructive" /> : null}
        </View>
        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={isSubmitting || connecting}
            onPress={() => onOpenChange(false)}
          >
            Cancel
          </AlertDialogCancel>
          {connected ? (
            <AlertDialogAction
              testID="save-resource-submit"
              loading={isSubmitting}
              onPress={() => void submit()}
            >
              {isSubmitting ? "Saving…" : "Save"}
            </AlertDialogAction>
          ) : (
            <AlertDialogAction loading={connecting} onPress={() => void connect()}>
              Connect Kroger
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
