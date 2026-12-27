// Compare grocery wording: "2 Tomatoes, diced" and "tomato diced" share the same words.
// The singular form only has to be consistent, not correct English.
function singular(word: string) {
  // "cookie", "cookies" and "cooky" meet at one stem, as do "leaf" and "leaves".
  if (word.length >= 3 && word.endsWith("ie")) return `${word.slice(0, -2)}y`;
  if (/(?:lea|loa|hal)ves$/u.test(word)) return `${word.slice(0, -3)}f`;
  if (word.length < 4 || word.endsWith("ss")) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  // Only these endings add "es"; "cheeses" and "houses" just add "s".
  if (/(?:o|ch|sh|x|ss|z)es$/u.test(word)) return word.slice(0, -2);
  return word.endsWith("s") ? word.slice(0, -1) : word;
}

export function words(text: string): string[] {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/gu, "");
  return (plain.match(/[\p{L}\p{N}]+/gu) ?? []).map(singular);
}
