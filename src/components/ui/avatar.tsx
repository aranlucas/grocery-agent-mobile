import React from "react";
import { View, Text } from "react-native";
import { cn } from "@/lib/utils";

export interface AvatarProps extends React.ComponentPropsWithoutRef<typeof View> {
  className?: string;
  fallback?: string;
}

export function Avatar({ className, fallback, ...props }: AvatarProps) {
  return (
    <View
      className={cn(
        "size-14 items-center justify-center overflow-hidden rounded-full bg-muted",
        className,
      )}
      {...props}
    >
      <Text className="text-lg font-medium text-muted-foreground">{fallback ?? "?"}</Text>
    </View>
  );
}
