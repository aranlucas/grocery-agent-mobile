import React from "react";
import { View } from "react-native";
import { cn } from "@/lib/utils";

export interface SeparatorProps extends React.ComponentPropsWithoutRef<typeof View> {
  className?: string;
}

export function Separator({ className, ...props }: SeparatorProps) {
  return <View className={cn("h-px w-full bg-border", className)} {...props} />;
}
