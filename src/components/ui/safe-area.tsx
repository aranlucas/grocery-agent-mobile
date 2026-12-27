import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";
import { cn } from "@/lib/utils";

const UniwindSafeAreaView = withUniwind(SafeAreaView);

export interface SafeAreaProps extends React.ComponentPropsWithoutRef<typeof SafeAreaView> {
  className?: string;
  children?: React.ReactNode;
}

export function SafeArea({ className, children, style, ...props }: SafeAreaProps) {
  return (
    <UniwindSafeAreaView className={cn("flex-1 bg-background", className)} style={style} {...props}>
      {children}
    </UniwindSafeAreaView>
  );
}
