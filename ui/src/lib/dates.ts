// Dates in forms (yyyy-mm-dd, the seller's own time zone) and moments (milliseconds since 1970, 0 = none).
export const dayText = (ms?: number) => {
  if (!ms) return "";
  const d = new Date(ms), two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
export const dayStart = (day: string) => (day ? new Date(day + "T00:00:00").getTime() : 0);
export const dayEnd = (day: string) => (day ? new Date(day + "T23:59:59").getTime() : 0);
export const niceDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "long" });
