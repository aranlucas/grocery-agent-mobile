import React from "react";
import { View, Text } from "react-native";
import { cn } from "@/lib/utils";

export interface PriceProps extends React.ComponentPropsWithoutRef<typeof View> {
  className?: string;
  amount: number;
  prefix?: string;
  textClassName?: string;
}

export function Price({ className, amount, prefix, textClassName, ...props }: PriceProps) {
  const formatter = React.useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }),
    [],
  );

  return (
    <View className={cn("flex-row items-baseline", className)} {...props}>
      {prefix && (
        <Text className={cn("me-1 text-sm text-muted-foreground", textClassName)}>{prefix}</Text>
      )}
      <Text className={cn("text-lg font-semibold text-foreground", textClassName)}>
        {formatter.format(amount)}
      </Text>
    </View>
  );
}
