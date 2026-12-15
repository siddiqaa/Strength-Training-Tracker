/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GymClockConfig {
  /** Signed offset in milliseconds: gymClockMs - phoneNowMs */
  offsetMs: number;
  /** Whether to display wall clock times in 24-hour format */
  use24Hour: boolean;
  /** Phone epoch timestamp (ms) when the gym clock was synced */
  syncedAt: number;
}

export const GYM_CLOCK_STORAGE_KEY = 'hlm_gym_clock_sync';
/** Expire stored gym clock sync after 8 hours so a new day's session starts fresh */
export const GYM_CLOCK_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

/**
 * Computes the signed offset in milliseconds (gymClockMs - phoneNowMs)
 * from a wall-clock time entered by the user.
 *
 * - In 12-hour mode (hours 1–12), resolves to the closest half-day match within (-6h, +6h],
 *   avoiding AM/PM friction for analog or 12h digital gym clocks and handling 11:58 -> 12:02 cleanly.
 * - In 24-hour mode (hours 0–23), resolves within (-12h, +12h], handling midnight rollovers cleanly.
 */
export function computeGymClockOffsetMs(
  hours: number,
  minutes: number,
  seconds: number = 0,
  use24Hour: boolean = false,
  nowMs: number = Date.now()
): number {
  const safeMinutes = Math.max(0, Math.min(59, Math.floor(minutes)));
  const safeSeconds = Math.max(0, Math.min(59, Math.floor(seconds)));
  const now = new Date(nowMs);

  if (use24Hour) {
    const safeHours = Math.max(0, Math.min(23, Math.floor(hours)));
    const gymSec = safeHours * 3600 + safeMinutes * 60 + safeSeconds;
    const phoneSec =
      now.getHours() * 3600 +
      now.getMinutes() * 60 +
      now.getSeconds() +
      now.getMilliseconds() / 1000;

    let diffSec = gymSec - phoneSec;
    const daySec = 24 * 3600;
    const halfDaySec = 12 * 3600;
    while (diffSec > halfDaySec) diffSec -= daySec;
    while (diffSec <= -halfDaySec) diffSec += daySec;

    return Math.round(diffSec * 1000);
  } else {
    const safeHours12 = ((Math.floor(hours) % 12) + 12) % 12; // maps 12 -> 0, 1..11 -> 1..11
    const gymSec = safeHours12 * 3600 + safeMinutes * 60 + safeSeconds;
    const phoneSec =
      (now.getHours() % 12) * 3600 +
      now.getMinutes() * 60 +
      now.getSeconds() +
      now.getMilliseconds() / 1000;

    let diffSec = gymSec - phoneSec;
    const halfDaySec = 12 * 3600;
    const quarterDaySec = 6 * 3600;
    while (diffSec > quarterDaySec) diffSec -= halfDaySec;
    while (diffSec <= -quarterDaySec) diffSec += halfDaySec;

    return Math.round(diffSec * 1000);
  }
}

/**
 * Converts a phone epoch timestamp into the corresponding gym clock timestamp.
 */
export function getGymClockTimestamp(phoneTimestampMs: number, offsetMs: number): number {
  return phoneTimestampMs + offsetMs;
}

/**
 * Formats an epoch timestamp as a clean wall-clock readout matching a gym clock.
 * Examples:
 *  - 12-hour with seconds: "6:20:45"
 *  - 24-hour with seconds: "18:20:45"
 *  - 12-hour without seconds: "6:20"
 */
export function formatWallClockTime(
  timestampMs: number,
  use24Hour: boolean = false,
  includeSeconds: boolean = true
): string {
  const d = new Date(timestampMs);
  const mins = d.getMinutes().toString().padStart(2, '0');
  const secs = d.getSeconds().toString().padStart(2, '0');

  if (use24Hour) {
    const hrs = d.getHours().toString().padStart(2, '0');
    return includeSeconds ? `${hrs}:${mins}:${secs}` : `${hrs}:${mins}`;
  }

  const hrs12 = d.getHours() % 12 || 12;
  return includeSeconds ? `${hrs12}:${mins}:${secs}` : `${hrs12}:${mins}`;
}

/**
 * Formats a signed millisecond offset into a concise human-readable delta string.
 * Examples: "+3m 40s", "-1m 15s", "+1h 2m", "0s"
 */
export function formatOffsetDelta(offsetMs: number): string {
  const totalSec = Math.round(offsetMs / 1000);
  if (totalSec === 0) return '0s';

  const sign = totalSec > 0 ? '+' : '-';
  const abs = Math.abs(totalSec);
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;

  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (secs > 0 && hrs === 0) parts.push(`${secs}s`);
  if (parts.length === 0) return '0s';

  return `${sign}${parts.join(' ')}`;
}

/**
 * Loads the persisted gym clock sync configuration if present and still within the session TTL.
 */
export function loadGymClockConfig(nowMs: number = Date.now()): GymClockConfig | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(GYM_CLOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GymClockConfig>;
    if (
      typeof parsed.offsetMs !== 'number' ||
      !Number.isFinite(parsed.offsetMs) ||
      typeof parsed.syncedAt !== 'number' ||
      !Number.isFinite(parsed.syncedAt)
    ) {
      return null;
    }
    if (nowMs - parsed.syncedAt > GYM_CLOCK_SESSION_TTL_MS || nowMs < parsed.syncedAt - 60_000) {
      window.localStorage.removeItem(GYM_CLOCK_STORAGE_KEY);
      return null;
    }
    return {
      offsetMs: parsed.offsetMs,
      use24Hour: Boolean(parsed.use24Hour),
      syncedAt: parsed.syncedAt,
    };
  } catch {
    return null;
  }
}

/**
 * Persists or clears the gym clock sync configuration in localStorage.
 */
export function saveGymClockConfig(config: GymClockConfig | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!config) {
      window.localStorage.removeItem(GYM_CLOCK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GYM_CLOCK_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}
