import { RNHostView, Row, Text as NativeText } from "@expo/ui";
import { View, type PressableProps } from "react-native";
import { useState, type ReactNode } from "react";
import { useResolveClassNames } from "uniwind";
import { UIHost } from "@/components/ui/native-host";
import { accessibilityHostProps } from "@/components/ui/native-accessibility";
import { NativeButton } from "@/components/ui/native-button";
import { Spinner } from "@/components/ui/spinner";
import { useThemeColor } from "@/hooks/use-theme-color";
import { cn } from "@/lib/utils";

export interface ButtonProps extends Omit<PressableProps, "onPress" | "children" | "style"> {
  variant?: "default" | "secondary" | "outline" | "ghost" | "destructive" | "link";
  size?: "sm" | "md" | "lg" | "icon";
  className?: string;
  textClassName?: string;
  children?: string;
  icon?: ReactNode;
  iconAfter?: ReactNode;
  loading?: boolean;
  onPress?: () => void;
}
export function Button({
  variant = "default",
  size = "md",
  className,
  textClassName,
  children,
  icon,
  iconAfter,
  loading,
  disabled,
  onPress,
  "aria-label": ariaLabel,
  accessibilityLabel = ariaLabel,
  accessibilityHint,
  accessibilityRole,
  accessibilityState,
  testID,
}: ButtonProps) {
  const [width, setWidth] = useState<number>();
  const isDisabled = Boolean(disabled || loading);
  const { background, textColor, constrained, fontSize } = useButtonStyle(
    variant,
    size,
    className,
    textClassName,
  );
  return (
    <UIHost
      className={cn("min-h-14 min-w-14", isDisabled && "opacity-50", className)}
      matchContents={process.env.EXPO_OS === "web" && constrained ? { vertical: true } : true}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessible={false}
      {...accessibilityHostProps(
        {
          accessibilityLabel: accessibilityLabel ?? children,
          accessibilityHint,
          accessibilityRole: accessibilityRole ?? "button",
          accessibilityState: {
            ...accessibilityState,
            disabled: isDisabled,
            busy: !!loading,
          },
        },
        onPress,
      )}
    >
      <NativeButton
        variant={variant}
        onPress={onPress}
        disabled={isDisabled}
        width={size === "icon" ? 56 : constrained ? width : undefined}
        background={background}
        foreground={textColor}
        testID={testID}
        accessibilityLabel={accessibilityLabel ?? children}
        accessibilityHint={accessibilityHint}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityState}
      >
        <Row spacing={8} alignment="center">
          {loading || icon ? (
            <RNHostView matchContents>
              <View
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
              >
                {loading ? <Spinner size="sm" color={textColor} /> : icon}
              </View>
            </RNHostView>
          ) : null}
          {children ? (
            <NativeText
              textStyle={{
                fontSize: fontSize,
                fontWeight: "600",
                color: textColor,
              }}
            >
              {children}
            </NativeText>
          ) : null}
          {!loading && iconAfter ? (
            <RNHostView matchContents>
              <View
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
              >
                {iconAfter}
              </View>
            </RNHostView>
          ) : null}
        </Row>
      </NativeButton>
    </UIHost>
  );
}

function useButtonStyle(
  variant: NonNullable<ButtonProps["variant"]>,
  size: NonNullable<ButtonProps["size"]>,
  className?: string,
  textClassName?: string,
) {
  const filled = variant === "default" || variant === "secondary" || variant === "destructive";
  const tone =
    variant === "destructive" ? "destructive" : variant === "secondary" ? "secondary" : "primary";
  const background = useThemeColor(`--color-${tone}`, "#15803d");
  const foreground = useThemeColor(
    filled ? `--color-${tone}-foreground` : "--color-primary",
    filled ? "#ffffff" : "#15803d",
  );
  const customStyle = useResolveClassNames(className ?? "");
  const customTextStyle = useResolveClassNames(textClassName ?? "");
  const constrained = constrainsButtonWidth(customStyle, size, variant);
  const textColor = typeof customTextStyle.color === "string" ? customTextStyle.color : foreground;
  return {
    background:
      typeof customStyle.backgroundColor === "string"
        ? customStyle.backgroundColor
        : filled
          ? background
          : "transparent",
    textColor,
    constrained,
    fontSize: customTextStyle.fontSize ?? (size === "sm" ? 14 : 16),
  };
}

function constrainsButtonWidth(
  customStyle: ReturnType<typeof useResolveClassNames>,
  size: ButtonProps["size"],
  variant: ButtonProps["variant"],
) {
  return (
    Boolean(customStyle.flex || customStyle.flexGrow || customStyle.width) ||
    (customStyle.alignSelf !== "flex-start" &&
      size !== "icon" &&
      size !== "sm" &&
      variant !== "ghost" &&
      variant !== "link")
  );
}
