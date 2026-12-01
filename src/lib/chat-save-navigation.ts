import type { useRouter } from "expo-router";
import { firstParam } from "@/lib/utils";

export const chatSaveParams = { save: "1" } as const;

export function isChatSave(value: string | string[] | undefined): boolean {
  return firstParam(value) === chatSaveParams.save;
}

export function returnAfterChatSave(
  fromChat: boolean,
  router: Pick<ReturnType<typeof useRouter>, "canGoBack" | "back" | "replace">,
): void {
  if (!fromChat) return;

  if (router.canGoBack()) router.back();
  else router.replace("/chat");
}
