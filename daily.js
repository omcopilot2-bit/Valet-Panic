// One schedule worldwide. Calendar days do not depend on the device time zone.
const dayMs = 86400000;
export const DAILY_COINS = 25;
const layouts = [
  ['Grand Entrance', 1, 4], ['Offset Lanes', 2, 5],
  ['Corner Dash', 7, 4], ['Split Rows', 4, 5],
];
export function dailyPlan(now = Date.now()) {
  const day = Math.floor(now / dayMs);
  const [name, layout, target] = layouts[day % layouts.length];
  let seed = day ^ 0x4f72a3bd;
  const next = n => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
  const bays = [1,2,3,4,5,6,7,8];
  // Rotate the opening assignment independently so consecutive previews differ.
  const first = (day * 3) % bays.length;
  [bays[0], bays[first]] = [bays[first], bays[0]];
  for (let i=bays.length-1;i>1;i--) {
    const j = 1 + next(i);
    [bays[i],bays[j]] = [bays[j],bays[i]];
  }
  return { date: new Date(day*dayMs).toISOString().slice(0,10), name, layout, target,
    bays: bays.slice(0,5), model:next(5), paint:next(5) };
}
export const tomorrowPlan = (now = Date.now()) => dailyPlan(now + dayMs);
export const bayNumber = n => String(n).padStart(2,'0');
