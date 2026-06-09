export const DEFAULT_ATTENDANCE_TZ = "America/New_York";

/**
 * Convert wall-clock "YYYY-MM-DD HH:mm:ss" in a given IANA timezone to UTC.
 */
export function wallClockToUtc(date: string, time: string, tz: string): Date {
  const localStr = `${date}T${time}`;
  const utcAssumed = new Date(localStr + "Z");
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(utcAssumed);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const h = g("hour") === "24" ? "00" : g("hour");
  const tzWall = new Date(
    `${g("year")}-${g("month")}-${g("day")}T${h}:${g("minute")}:${g("second")}Z`,
  );
  const offsetMs = tzWall.getTime() - utcAssumed.getTime();
  return new Date(utcAssumed.getTime() - offsetMs);
}

export function parseWallClockDateTime(
  dateTimeStr: string,
): { date: string; time: string } | null {
  const m = dateTimeStr
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}:${m[6]}` };
}

export function wallClockInTimezoneToUtc(
  dateTimeStr: string,
  tz: string,
): Date {
  const parsed = parseWallClockDateTime(dateTimeStr);
  if (!parsed) return new Date();
  return wallClockToUtc(parsed.date, parsed.time, tz || DEFAULT_ATTENDANCE_TZ);
}

export function formatUtcDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
