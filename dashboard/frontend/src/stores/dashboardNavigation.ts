// Compare decoded values rather than raw URL encodings (%20 and + are equivalent).
export function canonicalSearch(search: string): string {
  const params = new URLSearchParams(search);
  params.sort();
  return params.toString();
}
