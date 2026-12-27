import { Divider } from "@expo/ui/swift-ui";
import { UIHost } from "@/components/ui/native-host";
import { cn } from "@/lib/utils";
import type { SeparatorProps } from "./separator";
export function Separator({ className, ...props }: SeparatorProps) {
  return (
    <UIHost className={cn("h-px w-full", className)} {...props}>
      <Divider />
    </UIHost>
  );
}
