export function freeWindows(open, close, bookings, minimum) {
  const schedule = bookings
    .filter(([start, end]) => start < close && end > open)
    .sort(([a], [b]) => a - b);
  const windows = [];
  let cursor = open;
  for (const [start, end] of schedule) {
    if (start < cursor) continue;
    if (start - cursor >= minimum) windows.push([cursor, start]);
    cursor = end;
  }
  if (close - cursor >= minimum) windows.push([cursor, close]);
  return windows;
}
