const IST_OFFSET_MS = 5.5 * 3600 * 1000;

/** "6:30 AM" in India time, whatever the viewer's own time zone. */
export function timeIst(epochS: number): string {
  const d = new Date(epochS * 1000 + IST_OFFSET_MS);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Fri 18 Dec" in India time. */
export function dayIst(epochS: number): string {
  const d = new Date(epochS * 1000 + IST_OFFSET_MS);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

/** Value for <input type="datetime-local"> showing India time for an epoch. */
export function toIstInput(epochS: number): string {
  return new Date(epochS * 1000 + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** Parse a datetime-local value as India time. */
export function fromIstInput(v: string): Date {
  return new Date(`${v}:00+05:30`);
}

/** Tomorrow at 5:00 AM India time. */
export function defaultStart(): string {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const y = nowIst.getUTCFullYear();
  const mo = nowIst.getUTCMonth();
  const d = nowIst.getUTCDate() + 1;
  const t = new Date(Date.UTC(y, mo, d, 5, 0));
  return t.toISOString().slice(0, 16);
}

export function hoursMinutes(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}
