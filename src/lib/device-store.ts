import * as SecureStore from "expo-secure-store";

const onWeb = () => process.env.EXPO_OS === "web";

// Encode each identifier separately using only SecureStore-compatible characters.
const encode = (id: string) => Array.from(id, (c) => c.codePointAt(0)!.toString(16)).join("-");

export function deviceKey(kind: string, ...ids: string[]) {
  return [`${kind}.v1`, ...ids.map(encode)].join(".");
}

export const deviceStore = {
  async get(key: string) {
    return onWeb() ? localStorage.getItem(key) : SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string) {
    if (onWeb()) localStorage.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  },
  async remove(key: string) {
    if (onWeb()) localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  },
};
