export const string = (
  key: string,
  source: Record<string, unknown>,
): string | undefined => {
  const value = source[key];
  if (value !== undefined && (typeof value !== "string" || !value.trim()))
    throw new Error(`Invalid ${key}`);
  return value as string | undefined;
};
export const boolean = (
  key: string,
  source: Record<string, unknown>,
): boolean => {
  const value = source[key] ?? false;
  if (typeof value !== "boolean") throw new Error(`Invalid ${key}`);
  return value;
};
