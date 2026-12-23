// The colours are told apart by riders' names and numbered stops too.
export const RIDER_COLORS = ['#2563eb', '#db2777', '#d97706', '#0d9488', '#7c3aed', '#dc2626', '#4d7c0f', '#0369a1'];
export const riderColor = (rider) => RIDER_COLORS[(rider.number - 1) % RIDER_COLORS.length];

const DAY_START = 9 * 60; // the store's clock starts at 9:00 am

export function clockTime(minutes) {
  const total = Math.floor(DAY_START + minutes);
  const hour = Math.floor(total / 60) % 24;
  return `${hour % 12 || 12}:${String(total % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}
