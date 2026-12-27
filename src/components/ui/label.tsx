import React from "react";
import { Text } from "react-native";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: React.ComponentPropsWithoutRef<typeof Text>) {
  return (
    <Text
      className={cn("mb-2 text-sm leading-none font-medium text-foreground", className)}
      {...props}
    />
  );
}
