/** India has one time zone and no daylight saving: UTC+05:30. */
export const IST_OFFSET_S = 5.5 * 3600;

export function istHour(epochS: number): number {
  const local = epochS + IST_OFFSET_S;
  return Math.floor((((local % 86400) + 86400) % 86400) / 3600);
}

/** "6:05 AM" in India time. */
export function formatIst(epochS: number): string {
  const local = epochS + IST_OFFSET_S;
  const mins = Math.floor((((local % 86400) + 86400) % 86400) / 60);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** "सुबह 6:05" style time for Hindi text. */
export function formatIstHindi(epochS: number): string {
  const h24 = istHour(epochS);
  const local = epochS + IST_OFFSET_S;
  const m = Math.floor((((local % 3600) + 3600) % 3600) / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  let part: string;
  if (h24 >= 4 && h24 < 12) part = 'सुबह';
  else if (h24 >= 12 && h24 < 16) part = 'दोपहर';
  else if (h24 >= 16 && h24 < 20) part = 'शाम';
  else part = 'रात';
  return `${part} ${h12}:${String(m).padStart(2, '0')}`;
}

/** Round an epoch down to a whole number of minutes. */
export function floorToMinutes(epochS: number, minutes: number): number {
  const step = minutes * 60;
  return Math.floor(epochS / step) * step;
}
