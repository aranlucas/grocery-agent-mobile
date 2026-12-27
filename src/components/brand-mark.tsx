import { Image } from "expo-image";

export function BrandMark() {
  return (
    <Image
      accessibilityLabel="Grocery Agent"
      contentFit="contain"
      source={require("../../assets/splash-icon.png")}
      style={{ height: 52, width: 52 }}
    />
  );
}
