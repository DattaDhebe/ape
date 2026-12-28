export function freeWindows(open, close, bookings, minimum) {
  const schedule = bookings
    .filter(([start, end]) => start < close && end > open)
    .sort(([a], [b]) => a - b);
  if (!schedule.length) return close - open >= minimum ? [[open, close]] : [];

  const windows = [];
  let cursor = schedule[0][1];
  for (let i = 1; i < schedule.length; i++) {
    const [start, end] = schedule[i];
    if (start - cursor >= minimum) windows.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (close - cursor >= minimum) windows.push([cursor, close]);
  return windows;
}
