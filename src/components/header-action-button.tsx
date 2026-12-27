import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "react-native";
import { Icon } from "@/components/ui/icon";

export interface HeaderActionButtonProps {
  accessibilityLabel: string;
  icon: LucideIcon;
  onPress: () => void;
}

export function HeaderActionButton({ accessibilityLabel, icon, onPress }: HeaderActionButtonProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      className="min-h-14 min-w-14 items-center justify-center rounded-full active:bg-muted"
      onPress={onPress}
    >
      <Icon as={icon} className="size-5 text-foreground" />
    </Pressable>
  );
}
