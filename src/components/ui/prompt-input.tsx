import React, { createContext, useContext } from "react";
import { View } from "react-native";
import {
  NativeInput,
  type NativeInputProps,
  type NativeInputRef,
} from "@/components/ui/native-input";
import { Button, type ButtonProps } from "@/components/ui/button";
import { ArrowUp, Square } from "lucide-react-native";
import { useThemeColor } from "@/hooks/use-theme-color";
import { cn } from "@/lib/utils";

type PromptInputCtx = {
  text: string;
  setText: (t: string) => void;
  send: () => void;
  streaming?: boolean;
};
const Ctx = createContext<PromptInputCtx | null>(null);

export function usePromptInput(): PromptInputCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("PromptInput.* components must be used inside <PromptInput>");
  return ctx;
}

export interface PromptInputProps extends React.ComponentPropsWithoutRef<typeof View> {
  className?: string;
  value: string;
  onChangeText: (text: string) => void;
  onSend?: (text: string) => void;
  /** While `streaming`, PromptInputSend becomes a stop button firing this. */
  onStop?: () => void;
  streaming?: boolean;
}

export function PromptInput({
  className,
  value,
  onChangeText,
  onSend,
  onStop,
  streaming,
  children,
  ...props
}: PromptInputProps) {
  const send = () => {
    if (streaming) return onStop?.();
    const t = value.trim();
    if (!t) return;
    onSend?.(t);
  };

  return (
    <Ctx.Provider value={{ text: value, setText: onChangeText, send, streaming }}>
      <View
        className={cn("rounded-3xl border border-input bg-background px-3 pt-3 pb-2", className)}
        {...props}
      >
        {children}
      </View>
    </Ctx.Provider>
  );
}

export type PromptInputTextareaProps = Omit<
  NativeInputProps,
  "multiline" | "value" | "onChangeText"
>;

export const PromptInputTextarea = React.forwardRef<NativeInputRef, PromptInputTextareaProps>(
  function PromptInputTextarea({ className, ...props }, ref) {
    const { text, setText } = usePromptInput();
    return (
      <NativeInput
        ref={ref}
        multiline
        style={{ padding: 0 }}
        value={text}
        onChangeText={setText}
        numberOfLines={3}
        className={cn("w-full", className)}
        placeholder="How can I help you today?"
        accessibilityLabel="Message"
        {...props}
      />
    );
  },
);

export function PromptInputSend({ className, ...props }: ButtonProps) {
  const { text, send, streaming } = usePromptInput();
  const canSend = text.trim().length > 0;
  const foreground = useThemeColor("--color-primary-foreground", "#ffffff");
  return (
    <Button
      onPress={send}
      disabled={!canSend && !streaming}
      className={className}
      size="icon"
      accessibilityLabel={streaming ? "Stop generating" : "Send message"}
      icon={
        streaming ? (
          <Square size={14} color={foreground} fill={foreground} />
        ) : (
          <ArrowUp size={20} color={foreground} strokeWidth={2.5} />
        )
      }
      {...props}
    />
  );
}
