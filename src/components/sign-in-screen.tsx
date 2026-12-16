import { useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/shared-auth";

export function SignInScreen() {
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <View className="flex-1 justify-center gap-4 bg-background p-7">
      <Text variant="h4">Grocery Agent</Text>
      <Text variant="muted">
        Sign in with your shared account to open your grocery plans. Ask your operator for access.
      </Text>
      <Button
        loading={busy}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          setError("");
          void signIn()
            .catch(() => setError("Sign-in was not completed. Please try again."))
            .finally(() => setBusy(false));
        }}
      >
        Sign in
      </Button>
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}
