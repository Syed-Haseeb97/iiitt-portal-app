import { getISTMinutesNow } from '../data';

type WindowPool = {
  playful: ((name: string) => string)[];
  casual: ((name: string) => string)[];
};

const LATE_NIGHT: WindowPool = {
  playful: [
    () => 'Hello, night owl',
    (n) => `Moonlit grind, ${n}?`,
    (n) => `Burning midnight oil, ${n}?`,
    (n) => `Late-night prep, ${n}?`,
    (n) => `Good evening, night owl`,
  ],
  casual: [
    (n) => `Still up, ${n}?`,
    (n) => `Back at it late, ${n}`,
  ],
};

const EARLY_MORNING: WindowPool = {
  playful: [
    (n) => `Filter coffee time, ${n}?`,
    (n) => `Early bird mode, ${n}`,
    (n) => `Rise & shine, ${n}`,
  ],
  casual: [
    (n) => `Good morning, ${n}`,
    (n) => `Fresh start, ${n}`,
  ],
};

const MORNING: WindowPool = {
  playful: [
    (n) => `Chai & lectures, ${n}?`,
    (n) => `Ready for the 9:20, ${n}?`,
    (n) => `Campus mode on, ${n}`,
  ],
  casual: [
    (n) => `Good morning, ${n}`,
    (n) => `Back at it, ${n}`,
    (n) => `${n} returns!`,
  ],
};

const AFTERNOON: WindowPool = {
  playful: [
    (n) => `Coffee & lab time, ${n}?`,
    (n) => `Surviving afternoon labs, ${n}?`,
    (n) => `Post-lunch focus, ${n}`,
  ],
  casual: [
    (n) => `Good afternoon, ${n}`,
    (n) => `Back at it, ${n}`,
    (n) => `${n} returns!`,
  ],
};

const EVENING: WindowPool = {
  playful: [
    (n) => `Chai break & deadlines, ${n}?`,
    (n) => `Evening unwind, ${n}`,
    (n) => `Hostel desk check-in, ${n}`,
  ],
  casual: [
    (n) => `Good evening, ${n}`,
    (n) => `Back at it, ${n}`,
    (n) => `${n} returns!`,
  ],
};

const NIGHT: WindowPool = {
  playful: [
    (n) => `Moonlit study, ${n}?`,
    () => 'Good evening, night owl',
    (n) => `Night owl mode, ${n}`,
    (n) => `Wrapping up today, ${n}?`,
  ],
  casual: [
    (n) => `Good evening, ${n}`,
    (n) => `Back at it, ${n}`,
  ],
};

function poolForHour(hour: number): WindowPool {
  if (hour >= 0 && hour < 5) return LATE_NIGHT;
  if (hour >= 5 && hour < 9) return EARLY_MORNING;
  if (hour >= 9 && hour < 12) return MORNING;
  if (hour >= 12 && hour < 17) return AFTERNOON;
  if (hour >= 17 && hour < 21) return EVENING;
  return NIGHT;
}

export function getGreetingCandidates(name: string, istMins = getISTMinutesNow()): string[] {
  const hour = Math.floor(istMins / 60) % 24;
  const pool = poolForHour(hour);
  // Mix playful and casual lines so rotating alternates naturally like Claude's UI
  const mixed: ((n: string) => string)[] = [];
  const maxLen = Math.max(pool.playful.length, pool.casual.length);
  for (let i = 0; i < maxLen; i++) {
    if (pool.playful[i]) mixed.push(pool.playful[i]!);
    if (pool.casual[i]) mixed.push(pool.casual[i]!);
  }
  return mixed.map((fn) => fn(name));
}

const SESSION_SEED = Math.floor(Math.random() * 1000);

export function pickGreeting(name: string, offset = 0, istMins = getISTMinutesNow()): string {
  const candidates = getGreetingCandidates(name, istMins);
  const idx = (SESSION_SEED + offset) % candidates.length;
  return candidates[idx] ?? `Hello, ${name}`;
}
