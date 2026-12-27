export { cn } from "cn";

export function itemsLabel(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

/** Reads a typed quantity, accepting a decimal comma ("2,5") from comma-decimal keyboards. */
export function parseQuantity(text: string): number {
  const trimmed = text.trim();
  return Number(/^[^.,]*,[^.,]*$/u.test(trimmed) ? trimmed.replace(",", ".") : trimmed);
}

export function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}
