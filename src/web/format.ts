export function centsToReaisStr(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function reaisStrToCents(value: string): number {
  return Math.round(Number(value.trim().replace(",", ".")) * 100);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// Formats a Date as a value usable in an <input type="datetime-local">, in local time (honors
// process TZ) — the inverse of what the browser sends back on submit.
export function toDatetimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
