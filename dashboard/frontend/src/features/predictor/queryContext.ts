export function keepFixtureData<T>(
  previousData: T | undefined,
  previousQuery: { queryKey: readonly unknown[] } | undefined,
  fixture: readonly [string, string, string, string | null],
): T | undefined {
  return previousQuery && fixture.every((part, index) => previousQuery.queryKey[index + 1] === part)
    ? previousData
    : undefined;
}
