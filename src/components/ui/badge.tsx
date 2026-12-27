import React from "react";
import { View, Text } from "react-native";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.ComponentPropsWithoutRef<typeof View> {
  className?: string;
  children: string;
}

export function Badge({ className, children, ...props }: BadgeProps) {
  return (
    <View
      className={cn(
        "flex-row items-center rounded-full border border-border bg-transparent px-2.5 py-0.5",
        className,
      )}
      {...props}
    >
      <Text className="text-xs font-semibold text-foreground">{children}</Text>
    </View>
  );
}
