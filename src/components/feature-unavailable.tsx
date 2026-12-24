import { useRouter } from "expo-router";
import { Hourglass } from "lucide-react-native";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";

function FeatureUnavailable({ title }: { title: string }) {
  const router = useRouter();
  return (
    <Screen contentContainerClassName="grow justify-center">
      <EmptyState
        icon={<Icon as={Hourglass} className="size-7 text-primary" />}
        title={title}
        description="You can still plan in chat, save grocery lists and track your pantry."
        action={{ label: "Go home", onPress: () => router.replace("/") }}
      />
    </Screen>
  );
}

export const RecipesUnavailable = () => (
  <FeatureUnavailable title="Saved recipes aren’t available right now" />
);
export const HouseholdsUnavailable = () => (
  <FeatureUnavailable title="Households aren’t available right now" />
);
