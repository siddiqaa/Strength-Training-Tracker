import { Workout } from '../../types';

export interface DeloadPeriod {
  start: Date;
  end: Date;
  days: number;
}

/**
 * Checks if two dates represent the same local calendar day.
 */
export function parseWorkoutDate(rawDate: any): number {
  if (!rawDate) return Date.now();
  if (typeof rawDate.toMillis === 'function') {
    return rawDate.toMillis();
  }
  if (typeof rawDate.seconds === 'number') {
    return rawDate.seconds * 1000;
  }
  if (typeof rawDate === 'number' && !isNaN(rawDate)) {
    return rawDate;
  }
  if (rawDate instanceof Date) {
    const time = rawDate.getTime();
    return isNaN(time) ? Date.now() : time;
  }
  if (typeof rawDate === 'string') {
    const time = new Date(rawDate).getTime();
    return isNaN(time) ? Date.now() : time;
  }
  return Date.now();
}

/**
 * Checks if two dates represent the same local calendar day.
 */
export function isSameDay(d1: Date | number, d2: Date | number): boolean {
  const date1 = typeof d1 === 'number' ? new Date(d1) : d1;
  const date2 = typeof d2 === 'number' ? new Date(d2) : d2;
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  );
}

/**
 * Filters workouts to keep only those within the last 60 days up to today.
 */
export function filterLast60DaysWorkouts(workouts: Workout[], now: Date = new Date()): Workout[] {
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  const sixtyDaysAgoStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime() - 60 * 24 * 60 * 60 * 1000;

  return workouts.filter(w => {
    const time = parseWorkoutDate(w.date);
    return time >= sixtyDaysAgoStart && time <= todayEnd;
  });
}

/**
 * Calculates whether the user needs a deload.
 * A deload is needed if there has NOT been a break of 6 days or more
 * at any time in the last 60 days.
 */
export function calculateShowDeloadBadge(workouts: Pick<Workout, 'date'>[], now: Date = new Date()): boolean {
  if (workouts.length === 0) return false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sixtyDaysAgoStart = todayStart - 60 * 24 * 60 * 60 * 1000;

  const workoutDaysSet = new Set<number>();
  workouts.forEach(w => {
    if (w.date >= sixtyDaysAgoStart) {
      const d = new Date(w.date);
      d.setHours(0, 0, 0, 0);
      workoutDaysSet.add(d.getTime());
    }
  });

  let maxConsecutiveBreakDays = 0;
  let currentBreakDays = 0;

  for (let i = 0; i <= 60; i++) {
    const dayTime = sixtyDaysAgoStart + i * 24 * 60 * 60 * 1000;
    if (!workoutDaysSet.has(dayTime)) {
      currentBreakDays++;
      if (currentBreakDays > maxConsecutiveBreakDays) {
        maxConsecutiveBreakDays = currentBreakDays;
      }
    } else {
      currentBreakDays = 0;
    }
  }

  return maxConsecutiveBreakDays < 6;
}

/**
 * Finds the most recent deload period (a consecutive break of 6 or more days)
 * in workout history.
 */
export function getLastDeloadPeriod(
  workouts: Pick<Workout, 'date'>[],
  now: Date = new Date()
): DeloadPeriod | null {
  if (!workouts || workouts.length === 0) return null;

  const dayMs = 24 * 60 * 60 * 1000;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const uniqueWorkoutDaysSet = new Set<number>();
  workouts.forEach(w => {
    if (w.date) {
      const d = new Date(w.date);
      d.setHours(0, 0, 0, 0);
      uniqueWorkoutDaysSet.add(d.getTime());
    }
  });

  const sortedWorkoutDays = Array.from(uniqueWorkoutDaysSet).sort((a, b) => a - b);
  if (sortedWorkoutDays.length === 0) return null;

  const latestWorkoutDay = sortedWorkoutDays[sortedWorkoutDays.length - 1];

  const diffDaysFromLatest = Math.round((todayStart - latestWorkoutDay) / dayMs);
  if (diffDaysFromLatest >= 6) {
    const startRest = new Date(latestWorkoutDay + dayMs);
    const endRest = new Date(todayStart);
    const count = Math.round((endRest.getTime() - startRest.getTime()) / dayMs) + 1;
    return {
      start: startRest,
      end: endRest,
      days: count
    };
  }

  for (let i = sortedWorkoutDays.length - 1; i > 0; i--) {
    const prevWorkoutDay = sortedWorkoutDays[i - 1];
    const currWorkoutDay = sortedWorkoutDays[i];
    const gapDays = Math.round((currWorkoutDay - prevWorkoutDay) / dayMs);
    const restDaysCount = gapDays - 1;

    if (restDaysCount >= 6) {
      const startRest = new Date(prevWorkoutDay + dayMs);
      const endRest = new Date(currWorkoutDay - dayMs);
      return {
        start: startRest,
        end: endRest,
        days: restDaysCount
      };
    }
  }

  return null;
}

/**
 * Formats a deload period into a compact readable string, e.g. "Aug 2 – Aug 7".
 */
export function formatDeloadPeriod(period: DeloadPeriod): string {
  const startStr = period.start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const sameYear = period.start.getFullYear() === period.end.getFullYear();
  const currentYear = new Date().getFullYear();

  if (!sameYear) {
    const startYearStr = period.start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const endYearStr = period.end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${startYearStr} – ${endYearStr}`;
  }

  if (period.start.getFullYear() !== currentYear) {
    const endYearStr = period.end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${startStr} – ${endYearStr}`;
  }

  const endStr = period.end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${startStr} – ${endStr}`;
}

/**
 * Returns the workout entry for a given exercise and intensity from the last relevant day for that intensity.
 */
export function getLastDayWorkoutForExercise(
  workouts: Workout[],
  exerciseName: string,
  intensity: 'Heavy' | 'Light' | 'Medium'
): Workout | undefined {
  const lastIntensityWorkout = workouts.find(w => w.intensity === intensity);
  if (!lastIntensityWorkout) return undefined;

  const lastDayDate = new Date(lastIntensityWorkout.date);

  return workouts.find(w =>
    w.intensity === intensity &&
    w.exerciseName === exerciseName &&
    isSameDay(new Date(w.date), lastDayDate)
  );
}
