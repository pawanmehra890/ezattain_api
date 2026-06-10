/**
 * Capitalizes the first character of a person name field.
 */
export function capitalizeFirstChar(value?: string | null): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Normalizes a person name field for persistence.
 */
export function formatPersonName(value?: string | null): string {
  if (!value) return "";
  return capitalizeFirstChar(value.trim());
}

/**
 * Capitalizes the first character of the first and remaining name parts.
 */
export function formatFullPersonName(name?: string | null): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "";
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return capitalizeFirstChar(parts[0]);
  return `${capitalizeFirstChar(parts[0])} ${capitalizeFirstChar(parts.slice(1).join(" "))}`.trim();
}
