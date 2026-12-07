export function calendarBooking(title: string, localStart: string, timezone: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localStart)) return undefined;
  const start = new Date(localStart + ":00Z");
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 16) !== localStart) return undefined;
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    return undefined;
  }
  if (!timezone) return undefined;
  const end = new Date(start.getTime() + 30 * 60_000);
  const wallTime = (date: Date) => date.toISOString().slice(0, 19).replace(/[-:]/g, "");
  const url = new URL("https://calendar.google.com/calendar/render");
  url.search = new URLSearchParams({
    action: "TEMPLATE", text: title, dates: wallTime(start) + "/" + wallTime(end), ctz: timezone,
  }).toString();
  return url.href;
}
