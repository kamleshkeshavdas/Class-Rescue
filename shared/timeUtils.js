/**
 * Time utilities using numeric minutes from midnight and half-open intervals [start, end).
 * Half-open intervals prevent false clashes between consecutive periods (e.g., 10-11 and 11-12).
 */

export const DAY_START_MIN = 10 * 60; // 10:00 AM = 600
export const DAY_END_MIN = 13 * 60;   // 1:00 PM  = 780

export const ACADEMIC_PERIODS = Object.freeze([
  { id: 'P1', startMin: 600, endMin: 660, label: '10:00 AM – 11:00 AM', shortLabel: '10–11' },
  { id: 'P2', startMin: 660, endMin: 720, label: '11:00 AM – 12:00 PM', shortLabel: '11–12' },
  { id: 'P3', startMin: 720, endMin: 780, label: '12:00 PM – 1:00 PM', shortLabel: '12–1' },
]);

/**
 * Returns true if two half-open intervals [aStart, aEnd) and [bStart, bEnd) overlap.
 */
export function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Returns true if outer [outerStart, outerEnd) completely covers inner [innerStart, innerEnd).
 */
export function intervalCovers(outerStart, outerEnd, innerStart, innerEnd) {
  return outerStart <= innerStart && outerEnd >= innerEnd;
}

/**
 * Formats minutes from midnight as 12-hour clock label (e.g., 600 -> "10:00 AM", 720 -> "12:00 PM", 780 -> "1:00 PM").
 */
export function formatTime(minutes) {
  if (typeof minutes !== 'number' || Number.isNaN(minutes)) return '';
  const total = Math.round(minutes);
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (m === 0) return `${h12}:00 ${suffix}`;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Formats minutes compactly for notices or chips (e.g., 660 -> "11 AM", 720 -> "12 PM", 690 -> "11:30 AM").
 */
export function formatTimeShort(minutes) {
  if (typeof minutes !== 'number' || Number.isNaN(minutes)) return '';
  const total = Math.round(minutes);
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (m === 0) return `${h12} ${suffix}`;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatRange(startMin, endMin) {
  return `${formatTime(startMin)} – ${formatTime(endMin)}`;
}

export function formatRangeNotice(startMin, endMin) {
  return `${formatTimeShort(startMin)} to ${formatTimeShort(endMin)}`;
}

export function formatRangeShort(startMin, endMin) {
  const sH24 = Math.floor(startMin / 60);
  const eH24 = Math.floor(endMin / 60);
  const sH12 = sH24 % 12 === 0 ? 12 : sH24 % 12;
  const eH12 = eH24 % 12 === 0 ? 12 : eH24 % 12;
  const sM = startMin % 60;
  const eM = endMin % 60;
  if (sM === 0 && eM === 0) return `${sH12}–${eH12}`;
  return `${formatTimeShort(startMin)}–${formatTimeShort(endMin)}`;
}

/**
 * Normalizes an academic hour integer (e.g., 10, 11, 12, 1) to minutes from midnight.
 * Treats 12–1 as noon to 1 PM as required by the official timetable.
 */
export function normalizeAcademicHour(hour, minute = 0, meridiem = null) {
  let h = Number(hour);
  const m = Number(minute) || 0;
  if (Number.isNaN(h) || h < 0 || h > 23 || m < 0 || m > 59) return null;

  if (meridiem) {
    const mer = meridiem.toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
  } else {
    // Academic timetable context: 1..6 are PM (12 = noon, 1 = 1 PM, etc.), 7..11 are AM
    if (h >= 1 && h <= 6) h += 12;
  }
  return h * 60 + m;
}
