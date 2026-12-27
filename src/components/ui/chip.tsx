import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ChipProps extends Omit<ButtonProps, "variant" | "size"> {
  children: string;
  selected?: boolean;
}

export function Chip({ selected, children, accessibilityState, className, ...props }: ChipProps) {
  return (
    <Button
      {...props}
      className={cn("self-start", className)}
      variant={selected ? "default" : "outline"}
      accessibilityState={{ ...accessibilityState, selected }}
    >
      {children}
    </Button>
  );
}
