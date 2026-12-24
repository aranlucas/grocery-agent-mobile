// Compare grocery wording: "2 Tomatoes, diced" and "tomato diced" share the same words.
// The singular form only has to be consistent, not correct English.
function singular(word: string) {
  if (word.length < 4 || word.endsWith("ss")) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (/(?:o|ch|sh|x|s)es$/u.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

export function words(text: string): string[] {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/gu, "");
  return (plain.match(/[\p{L}\p{N}]+/gu) ?? []).map(singular);
}
