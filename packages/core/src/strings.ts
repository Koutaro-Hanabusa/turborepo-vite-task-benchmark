export function normalizeLabel(value: string): string {
  return value.trim().replaceAll(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export function titleCase(value: string): string {
  return normalizeLabel(value)
    .split(" ")
    .map((word) => word.charAt(0).toLocaleUpperCase("en-US") + word.slice(1))
    .join(" ");
}
