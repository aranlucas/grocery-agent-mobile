import { expect, test, vi } from "vitest";
import { chatSaveParams, isChatSave, returnAfterChatSave } from "@/lib/chat-save-navigation";

test("recognizes the chat save marker and only the first query value", () => {
  expect(chatSaveParams).toEqual({ save: "1" });
  expect(isChatSave("1")).toBe(true);
  expect(isChatSave(["1", "0"])).toBe(true);
  expect(isChatSave(["0", "1"])).toBe(false);
  expect(isChatSave([])).toBe(false);
  expect(isChatSave(undefined)).toBe(false);
});

test.each([
  { fromChat: false, hasHistory: true, expected: [] },
  { fromChat: true, hasHistory: true, expected: ["back"] },
  { fromChat: true, hasHistory: false, expected: ["/chat"] },
])(
  "returns after saving according to the marker and history ($fromChat, $hasHistory)",
  ({ fromChat, hasHistory, expected }) => {
    const destinations: string[] = [];
    const canGoBack = vi.fn(() => hasHistory);
    returnAfterChatSave(fromChat, {
      canGoBack,
      back: () => {
        destinations.push("back");
      },
      replace: (href) => {
        destinations.push(String(href));
      },
    });
    expect(canGoBack).toHaveBeenCalledTimes(fromChat ? 1 : 0);
    expect(destinations).toEqual(expected);
  },
);
