import {
  PlanFeatureLike,
  PlanResourceKey,
  PlanResourceLimits,
} from "./plan-limits.types";

const RESOURCE_LABELS: Record<PlanResourceKey, string[]> = {
  facilities: ["facility", "facilities"],
  devices: ["device", "devices"],
  clients: ["client", "clients"],
  rooms: ["room", "rooms"],
};

const DEFAULT_LIMITS: PlanResourceLimits = {
  facilities: null,
  devices: null,
  clients: null,
  rooms: null,
};

function normalizeLabel(label?: string): string {
  return (label ?? "").trim().toLowerCase();
}

function parseNumericLimit(raw?: string): number | null | undefined {
  if (!raw?.trim()) return undefined;
  const text = raw.trim();
  if (/unlimited/i.test(text)) return null;
  const match = text.match(/(\d+)/);
  if (!match) return undefined;
  const value = parseInt(match[1], 10);
  return Number.isFinite(value) ? value : undefined;
}

function matchResourceKey(label: string): PlanResourceKey | null {
  const normalized = normalizeLabel(label);
  if (!normalized) return null;

  for (const [key, aliases] of Object.entries(RESOURCE_LABELS) as [
    PlanResourceKey,
    string[],
  ][]) {
    if (
      aliases.some(
        (alias) =>
          normalized === alias ||
          normalized.startsWith(`${alias} `) ||
          normalized.includes(` ${alias}`),
      )
    ) {
      return key;
    }
  }

  return null;
}

export function parsePlanResourceLimits(
  features: PlanFeatureLike[] | undefined | null,
): PlanResourceLimits {
  const limits: PlanResourceLimits = { ...DEFAULT_LIMITS };
  if (!features?.length) return limits;

  for (const feature of features) {
    if (feature.included === false) continue;

    const key = matchResourceKey(feature.label ?? "");
    if (!key) continue;

    const fromValue = parseNumericLimit(feature.value);
    const fromLabel = parseNumericLimit(feature.label);
    const parsed = fromValue !== undefined ? fromValue : fromLabel;
    if (parsed !== undefined) {
      limits[key] = parsed;
    }
  }

  return limits;
}

export function getResourceDisplayName(key: PlanResourceKey): string {
  switch (key) {
    case "facilities":
      return "facilities";
    case "devices":
      return "devices";
    case "clients":
      return "clients";
    case "rooms":
      return "rooms";
    default:
      return key;
  }
}
