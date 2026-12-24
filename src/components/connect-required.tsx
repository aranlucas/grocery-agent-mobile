import { ShoppingCart } from "lucide-react-native";
import { View } from "react-native";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { useKrogerConnection } from "@/hooks/use-kroger-connection";

/** Shown instead of saved lists or the pantry until the shopper grants access to them. */
export function ConnectRequired({
  title,
  description,
  inline = false,
}: {
  title: string;
  description?: string;
  /** Sits above content that already loaded, so losing access does not hide it. */
  inline?: boolean;
}) {
  const { connect, connecting, error } = useKrogerConnection();
  return (
    <View className="gap-3">
      {inline ? (
        <Alert title={title} />
      ) : (
        <EmptyState
          className="pb-0"
          icon={<Icon as={ShoppingCart} className="size-7 text-primary" />}
          title={title}
          description={description}
        />
      )}
      <Button
        className={inline ? undefined : "w-full max-w-xs self-center"}
        loading={connecting}
        size="lg"
        onPress={() => void connect()}
      >
        Connect Kroger
      </Button>
      {error ? <Alert title={error} variant="destructive" /> : null}
    </View>
  );
}
