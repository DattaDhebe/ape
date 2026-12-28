export function freeWindows(open, close, bookings, minimum) {
  bookings.sort(([a], [b]) => a - b);
  const windows = [];
  let cursor = open;
  for (const [start, end] of bookings) {
    if (start >= close) break;
    if (start - cursor >= minimum) windows.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (close - cursor >= minimum) windows.push([cursor, close]);
  return windows;
}
