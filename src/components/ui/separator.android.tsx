import { HorizontalDivider } from "@expo/ui/jetpack-compose";
import { UIHost } from "@/components/ui/native-host";
import { useThemeColor } from "@/hooks/use-theme-color";
import { cn } from "@/lib/utils";
import type { SeparatorProps } from "./separator";
export function Separator({ className, ...props }: SeparatorProps) {
  const color = useThemeColor("--color-border", "#dfe5dc");
  return (
    <UIHost className={cn("h-px w-full", className)} {...props}>
      <HorizontalDivider color={color} thickness={1} />
    </UIHost>
  );
}
