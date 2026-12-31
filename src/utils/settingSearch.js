const simplify = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

// Every word has to start a word of the texts, in any order
export const matchesSearch = (query, texts) => {
  const words = simplify(texts.filter(Boolean).join(' ')).split(/[^\p{L}\p{N}]+/u);
  return simplify(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .every((part) => words.some((word) => word.startsWith(part)));
};
