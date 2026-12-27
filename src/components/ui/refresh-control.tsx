import React from "react";
import { RefreshControl as RNRefreshControl } from "react-native";
import { useThemeColor } from "@/hooks/use-theme-color";

export interface RefreshControlProps extends React.ComponentPropsWithoutRef<
  typeof RNRefreshControl
> {
  refreshing: boolean;
  onRefresh: () => void;
}

export function RefreshControl({ refreshing, onRefresh, ...props }: RefreshControlProps) {
  const themePrimary = useThemeColor("--color-primary", "#15803d");

  return (
    <RNRefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={themePrimary}
      colors={[themePrimary]}
      {...props}
    />
  );
}
