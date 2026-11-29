/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { calculateShowDeloadBadge, getLastDeloadPeriod, formatDeloadPeriod, getOrderedExerciseNames, createExerciseOrderItems, createExerciseOrderTuples, isSameDay, getLastDayWorkoutForExercise, parseWorkoutDate, isBWTarget, getWorkoutTotalReps, getWorkoutPlotValue, calculate60DayVolumeData, calculateEffectiveWeight, getYouTubeEmbedUrl, normalizeVideoUrl, isGoalAchieved, filterLast60DaysWorkouts, getRepDurationSeconds, calculateSessionDuration, formatDuration, formatClockTime } from './workoutUtils';
import { Workout, UserPlan, MUSCLE_GROUPS } from '../types';

describe('createExerciseOrderItems', () => {
  it('should convert string array into position objects', () => {
    const exercises = ['Squat', 'Bench Press', 'Barbell Row'];
    expect(createExerciseOrderItems(exercises)).toEqual([
      { exercise: 'Squat', position: 0 },
      { exercise: 'Bench Press', position: 1 },
      { exercise: 'Barbell Row', position: 2 }
    ]);
  });
});

describe('getOrderedExerciseNames', () => {
  it('should parse explicit position objects correctly', () => {
    const items = [
      { exercise: 'Deadlift', position: 2 },
      { exercise: 'Squat', position: 0 },
      { exercise: 'Bench Press', position: 1 }
    ];
    // Even if array order is shuffled during serialization/deserialization, it must sort by position index
    expect(getOrderedExerciseNames(items)).toEqual([
      'Squat',
      'Bench Press',
      'Deadlift'
    ]);
  });

  it('should parse legacy tuples or strings cleanly', () => {
    const tuples: [string, number][] = [
      ['Deadlift', 2],
      ['Squat', 0],
      ['Bench Press', 1]
    ];
    expect(getOrderedExerciseNames(tuples)).toEqual([
      'Squat',
      'Bench Press',
      'Deadlift'
    ]);
  });

  it('should handle legacy string array order', () => {
    const legacyArray = ['Squat', 'Bench Press', 'Deadlift'];
    expect(getOrderedExerciseNames(legacyArray)).toEqual([
      'Squat',
      'Bench Press',
      'Deadlift'
    ]);
  });

  it('should handle deletion in the middle and re-number position indices contiguous', () => {
    const initialExercises = ['Squat', 'Bench Press', 'Barbell Row', 'Deadlift'];
    // User deletes 'Bench Press'
    const remaining = initialExercises.filter(e => e !== 'Bench Press');
    const updatedItems = createExerciseOrderItems(remaining);
    
    expect(updatedItems).toEqual([
      { exercise: 'Squat', position: 0 },
      { exercise: 'Barbell Row', position: 1 },
      { exercise: 'Deadlift', position: 2 }
    ]);

    expect(getOrderedExerciseNames(updatedItems)).toEqual([
      'Squat',
      'Barbell Row',
      'Deadlift'
    ]);
  });

  it('should handle new exercises added into plan and assign next available position index on save', () => {
    const existingOrder = [
      { exercise: 'Squat', position: 0 },
      { exercise: 'Bench Press', position: 1 }
    ];
    const allActiveIncludingNew = ['Squat', 'Bench Press', 'Overhead Press'];
    
    // getOrderedExerciseNames places newly added exercises at the end
    const currentOrder = getOrderedExerciseNames(existingOrder, allActiveIncludingNew);
    expect(currentOrder).toEqual(['Squat', 'Bench Press', 'Overhead Press']);

    // When saved, createExerciseOrderItems re-indexes all items contiguously
    const savedOrder = createExerciseOrderItems(currentOrder);
    expect(savedOrder).toEqual([
      { exercise: 'Squat', position: 0 },
      { exercise: 'Bench Press', position: 1 },
      { exercise: 'Overhead Press', position: 2 }
    ]);
  });
});

describe('calculateShowDeloadBadge', () => {
  const referenceNow = new Date('2026-07-22T12:00:00Z');
  const dayMs = 24 * 60 * 60 * 1000;

  it('should return false if there are no workouts', () => {
    expect(calculateShowDeloadBadge([], referenceNow)).toBe(false);
  });

  it('should return true if the user has trained consistently with no 6-day break in the last 60 days', () => {
    // Workout every 3 days. Max consecutive break is 2 days.
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();
    
    for (let i = 0; i < 60; i += 3) {
      workouts.push({ date: todayTime - (i * dayMs) });
    }

    expect(calculateShowDeloadBadge(workouts, referenceNow)).toBe(true);
  });

  it('should return false if the user has a break of 6 days or more in the last 60 days', () => {
    // Train for 20 days, then 6 days of break, then train for another 34 days
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();

    // Workouts in the first block (days 0 to 20)
    for (let i = 0; i <= 20; i++) {
      workouts.push({ date: todayTime - (i * dayMs) });
    }

    // Days 21, 22, 23, 24, 25, 26 have no workouts (6 consecutive break days)

    // Workouts in the second block (days 27 to 60)
    for (let i = 27; i <= 60; i++) {
      workouts.push({ date: todayTime - (i * dayMs) });
    }

    expect(calculateShowDeloadBadge(workouts, referenceNow)).toBe(false);
  });

  it('should return false if the user has a break of exactly 6 days in the last 60 days', () => {
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();

    // Workout on day 0
    workouts.push({ date: todayTime });

    // Days 1, 2, 3, 4, 5, 6 are rest days (6 consecutive rest days)

    // Workout on day 7
    workouts.push({ date: todayTime - (7 * dayMs) });

    // Workout every 2 days for the rest of the 60 days
    for (let i = 8; i <= 60; i += 2) {
      workouts.push({ date: todayTime - (i * dayMs) });
    }

    expect(calculateShowDeloadBadge(workouts, referenceNow)).toBe(false);
  });

  it('should return true if the longest break is exactly 5 days', () => {
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();

    // Workout on day 0
    workouts.push({ date: todayTime });

    // Days 1, 2, 3, 4, 5 are rest days (5 consecutive rest days)

    // Workout on day 6
    workouts.push({ date: todayTime - (6 * dayMs) });

    // Workout every day or every other day elsewhere
    for (let i = 7; i <= 60; i += 2) {
      workouts.push({ date: todayTime - (i * dayMs) });
    }

    expect(calculateShowDeloadBadge(workouts, referenceNow)).toBe(true);
  });
});

describe('getLastDeloadPeriod', () => {
  const referenceNow = new Date('2026-08-04T12:00:00');
  const dayMs = 24 * 60 * 60 * 1000;

  it('should return null if there are no workouts', () => {
    expect(getLastDeloadPeriod([], referenceNow)).toBeNull();
  });

  it('should return null if the user has trained consistently with no 6-day break', () => {
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();
    for (let i = 0; i < 30; i += 2) {
      workouts.push({ date: todayTime - (i * dayMs) });
    }
    expect(getLastDeloadPeriod(workouts, referenceNow)).toBeNull();
  });

  it('should identify a 6-consecutive-day rest period between workouts', () => {
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();

    // Workout on Day 0
    workouts.push({ date: todayTime });

    // Days 1 to 6 are rest days (6 days: dayTime - 6*dayMs to dayTime - 1*dayMs)

    // Workout on Day 7
    workouts.push({ date: todayTime - (7 * dayMs) });

    const result = getLastDeloadPeriod(workouts, referenceNow);
    expect(result).not.toBeNull();
    expect(result?.days).toBe(6);
    expect(isSameDay(result!.start.getTime(), todayTime - (6 * dayMs))).toBe(true);
    expect(isSameDay(result!.end.getTime(), todayTime - (1 * dayMs))).toBe(true);
  });

  it('should return the most recent deload period when multiple breaks exist', () => {
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();

    // Workout on Day 0
    workouts.push({ date: todayTime });
    // Recent 7-day break: Days 1 to 7 are rest days
    // Workout on Day 8
    workouts.push({ date: todayTime - (8 * dayMs) });

    // Older 10-day break: Days 12 to 21 are rest days
    workouts.push({ date: todayTime - (11 * dayMs) });
    workouts.push({ date: todayTime - (22 * dayMs) });

    const result = getLastDeloadPeriod(workouts, referenceNow);
    expect(result).not.toBeNull();
    expect(result?.days).toBe(7);
    expect(isSameDay(result!.start.getTime(), todayTime - (7 * dayMs))).toBe(true);
    expect(isSameDay(result!.end.getTime(), todayTime - (1 * dayMs))).toBe(true);
  });

  it('should recognize an ongoing rest break of 6+ days up to today', () => {
    const workouts: { date: number }[] = [];
    const todayTime = referenceNow.getTime();

    // Latest workout was 8 days ago
    workouts.push({ date: todayTime - (8 * dayMs) });

    const result = getLastDeloadPeriod(workouts, referenceNow);
    expect(result).not.toBeNull();
    expect(result?.days).toBe(8);
    expect(isSameDay(result!.start.getTime(), todayTime - (7 * dayMs))).toBe(true);
    expect(isSameDay(result!.end.getTime(), todayTime)).toBe(true);
  });
});

describe('formatDeloadPeriod', () => {
  it('should format dates within the same year cleanly', () => {
    const start = new Date(2026, 7, 2); // Aug 2
    const end = new Date(2026, 7, 7);   // Aug 7
    const result = formatDeloadPeriod({ start, end, days: 6 });
    expect(result).toContain('Aug 2');
    expect(result).toContain('Aug 7');
  });

  it('should format dates across different years with years included', () => {
    const start = new Date(2025, 11, 28); // Dec 28, 2025
    const end = new Date(2026, 0, 4);     // Jan 4, 2026
    const result = formatDeloadPeriod({ start, end, days: 7 });
    expect(result).toContain('2025');
    expect(result).toContain('2026');
  });
});

describe('isSameDay', () => {
  it('should return true for timestamps on the same calendar day', () => {
    const d1 = new Date('2026-08-04T10:00:00').getTime();
    const d2 = new Date('2026-08-04T18:30:00').getTime();
    expect(isSameDay(d1, d2)).toBe(true);
  });

  it('should return false for timestamps on different calendar days', () => {
    const d1 = new Date('2026-08-04T10:00:00').getTime();
    const d2 = new Date('2026-07-28T10:00:00').getTime();
    expect(isSameDay(d1, d2)).toBe(false);
  });
});

describe('getLastDayWorkoutForExercise', () => {
  const aug4Morning = new Date('2026-08-04T09:00:00').getTime();
  const aug4Noon = new Date('2026-08-04T12:00:00').getTime();
  const jul28Noon = new Date('2026-07-28T12:00:00').getTime();

  const workouts: Workout[] = [
    { id: '1', userId: 'u1', exerciseName: 'Bench Press', intensity: 'Heavy', weight: 100, set1: 8, set2: 8, set3: 8, targetWeight: 100, targetReps: '8', targetSets: 3, rpe: 'M', date: aug4Noon },
    { id: '2', userId: 'u1', exerciseName: 'Squat', intensity: 'Heavy', weight: 140, set1: 8, set2: 8, set3: 8, targetWeight: 140, targetReps: '8', targetSets: 3, rpe: 'M', date: aug4Morning },
    { id: '3', userId: 'u1', exerciseName: 'Overhead Press', intensity: 'Heavy', weight: 60, set1: 8, set2: 8, set3: 8, targetWeight: 60, targetReps: '8', targetSets: 3, rpe: 'M', date: jul28Noon },
  ];

  it('should return the workout from the last relevant day (Aug 4)', () => {
    const result = getLastDayWorkoutForExercise(workouts, 'Bench Press', 'Heavy');
    expect(result?.id).toBe('1');
  });

  it('should return undefined if an exercise was skipped on the last relevant day (Aug 4)', () => {
    // Overhead Press was logged on Jul 28, but not on Aug 4 (the last Heavy day)
    const result = getLastDayWorkoutForExercise(workouts, 'Overhead Press', 'Heavy');
    expect(result).toBeUndefined();
  });
});

describe('parseWorkoutDate', () => {
  it('should correctly parse Firestore Timestamp objects with toMillis', () => {
    const fakeTimestamp = { toMillis: () => 1700000000000 };
    expect(parseWorkoutDate(fakeTimestamp)).toBe(1700000000000);
  });

  it('should correctly parse seconds object', () => {
    const fakeSeconds = { seconds: 1700000000 };
    expect(parseWorkoutDate(fakeSeconds)).toBe(1700000000000);
  });

  it('should return number as is', () => {
    expect(parseWorkoutDate(1700000000000)).toBe(1700000000000);
  });

  it('should handle pending serverTimestamp() sentinel objects without returning NaN', () => {
    const before = Date.now();
    const result = parseWorkoutDate({ _methodName: 'serverTimestamp' });
    const after = Date.now();
    expect(result).toBeGreaterThanOrEqual(before);
    expect(result).toBeLessThanOrEqual(after);
    expect(isNaN(result)).toBe(false);
  });

  it('should handle null/undefined without returning NaN', () => {
    expect(isNaN(parseWorkoutDate(null))).toBe(false);
    expect(isNaN(parseWorkoutDate(undefined))).toBe(false);
  });
});

describe('BW target and plot calculations', () => {
  const planWithBW: UserPlan = {
    userId: 'u1',
    Heavy: {
      'Pullups': { weight: 0, sets: 3, reps: '8', isBW: true },
      'Bench Press': { weight: 185, sets: 3, reps: '8', isBW: false }
    },
    Light: {
      'Pullups': { weight: 0, sets: 2, reps: '12', isBW: true }
    },
    Medium: {}
  };

  it('should detect isBWTarget from userPlan', () => {
    expect(isBWTarget('Pullups', 'Heavy', planWithBW)).toBe(true);
    expect(isBWTarget('Pullups', 'Light', planWithBW)).toBe(true);
    expect(isBWTarget('Bench Press', 'Heavy', planWithBW)).toBe(false);
    expect(isBWTarget('Squat', 'Heavy', planWithBW)).toBe(false);
  });

  it('should calculate total reps accurately', () => {
    const w: Workout = {
      userId: 'u1',
      exerciseName: 'Pullups',
      intensity: 'Heavy',
      weight: 0,
      set1: 10,
      set2: 8,
      set3: 6,
      date: Date.now()
    };
    expect(getWorkoutTotalReps(w)).toBe(24);
  });

  it('should plot total reps for BW exercises without multiplier', () => {
    const bwWorkout: Workout = {
      userId: 'u1',
      exerciseName: 'Pullups',
      intensity: 'Heavy',
      weight: 0,
      set1: 8,
      set2: 8,
      set3: 8,
      date: Date.now()
    };
    // 24 reps total
    expect(getWorkoutPlotValue(bwWorkout, planWithBW)).toBe(24);
  });

  it('should plot standard weight for non-BW exercises', () => {
    const regularWorkout: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Heavy',
      weight: 185,
      set1: 8,
      set2: 8,
      set3: 8,
      date: Date.now()
    };
    expect(getWorkoutPlotValue(regularWorkout, planWithBW)).toBe(185);
  });

  it('should include Abs in MUSCLE_GROUPS', () => {
    expect(MUSCLE_GROUPS).toContain('Abs');
  });
});

describe('calculate60DayVolumeData', () => {
  const refNow = new Date('2026-09-14T12:00:00Z');
  const dayMs = 24 * 60 * 60 * 1000;

  it('should return empty stats and zero volume for empty workouts', () => {
    const result = calculate60DayVolumeData([], refNow);
    expect(result.sessions).toEqual([]);
    expect(result.stats.totalVolume).toBe(0);
    expect(result.stats.heavyVolume).toBe(0);
    expect(result.stats.mediumVolume).toBe(0);
    expect(result.stats.lightVolume).toBe(0);
    expect(result.stats.totalSessions).toBe(0);
  });

  it('should calculate volume accurately categorized by Heavy, Medium, and Light sessions within 60 days', () => {
    const todayTime = refNow.getTime();

    const workouts: Workout[] = [
      // 5 days ago: Heavy session with Squat and Bench
      {
        id: '1',
        userId: 'u1',
        exerciseName: 'Squat',
        intensity: 'Heavy',
        weight: 200,
        set1: 8,
        set2: 8,
        set3: 8, // 24 reps * 200 = 4800 lbs
        date: todayTime - (5 * dayMs),
      },
      {
        id: '2',
        userId: 'u1',
        exerciseName: 'Bench Press',
        intensity: 'Heavy',
        weight: 150,
        set1: 8,
        set2: 8,
        set3: 8, // 24 reps * 150 = 3600 lbs
        date: todayTime - (5 * dayMs),
      },
      // Total Heavy volume on day -5 = 8400 lbs

      // 3 days ago: Light session with Squat (120 lbs, 2x15 = 30 reps = 3600 lbs)
      {
        id: '3',
        userId: 'u1',
        exerciseName: 'Squat',
        intensity: 'Light',
        weight: 120,
        set1: 15,
        set2: 15,
        date: todayTime - (3 * dayMs),
      },
      // Total Light volume on day -3 = 3600 lbs

      // 1 day ago: Medium session with Squat (150 lbs, 3x10 = 30 reps = 4500 lbs)
      {
        id: '4',
        userId: 'u1',
        exerciseName: 'Squat',
        intensity: 'Medium',
        weight: 150,
        set1: 10,
        set2: 10,
        set3: 10,
        date: todayTime - (1 * dayMs),
      },
      // Total Medium volume on day -1 = 4500 lbs

      // 70 days ago: Outside 60-day window!
      {
        id: '5',
        userId: 'u1',
        exerciseName: 'Deadlift',
        intensity: 'Heavy',
        weight: 300,
        set1: 5,
        set2: 5,
        date: todayTime - (70 * dayMs),
      }
    ];

    const result = calculate60DayVolumeData(workouts, refNow);

    // Only 3 sessions within 60 days
    expect(result.sessions.length).toBe(3);
    expect(result.stats.totalSessions).toBe(3);

    // Heavy session check
    expect(result.stats.heavySessions).toBe(1);
    expect(result.stats.heavyVolume).toBe(8400);
    expect(result.stats.avgHeavyVolume).toBe(8400);

    // Light session check
    expect(result.stats.lightSessions).toBe(1);
    expect(result.stats.lightVolume).toBe(3600);
    expect(result.stats.avgLightVolume).toBe(3600);

    // Medium session check
    expect(result.stats.mediumSessions).toBe(1);
    expect(result.stats.mediumVolume).toBe(4500);
    expect(result.stats.avgMediumVolume).toBe(4500);

    // Total volume: 8400 + 3600 + 4500 = 16500 lbs
    expect(result.stats.totalVolume).toBe(16500);

    // Check chronological order (oldest to newest): day -5 (Heavy), day -3 (Light), day -1 (Medium)
    expect(result.sessions[0].intensity).toBe('Heavy');
    expect(result.sessions[0].totalVolume).toBe(8400);
    expect(result.sessions[0].exerciseCount).toBe(2);

    expect(result.sessions[1].intensity).toBe('Light');
    expect(result.sessions[1].totalVolume).toBe(3600);

    expect(result.sessions[2].intensity).toBe('Medium');
    expect(result.sessions[2].totalVolume).toBe(4500);

    // Cumulative progression
    expect(result.cumulativeData.length).toBe(3);
    expect(result.cumulativeData[0].cumulativeTotal).toBe(8400);
    expect(result.cumulativeData[1].cumulativeTotal).toBe(12000);
    expect(result.cumulativeData[2].cumulativeTotal).toBe(16500);

    // Verify weekly buckets start on Monday
    expect(result.weeklyBuckets.length).toBeGreaterThan(0);
    result.weeklyBuckets.forEach(bucket => {
      const startDate = new Date(bucket.weekStart);
      const endDate = new Date(bucket.weekEnd);
      // Monday in JavaScript getDay() is 1
      expect(startDate.getDay()).toBe(1);
      // Sunday in JavaScript getDay() is 0
      expect(endDate.getDay()).toBe(0);
    });

    // Sum of all weekly buckets should match total volume of all sessions
    const weeklySum = result.weeklyBuckets.reduce((acc, b) => acc + b.totalVolume, 0);
    expect(weeklySum).toBe(16500);
  });
});

describe('normalizeVideoUrl', () => {
  it('should return empty string for null, undefined, or empty string', () => {
    expect(normalizeVideoUrl(undefined)).toBe('');
    expect(normalizeVideoUrl('')).toBe('');
    expect(normalizeVideoUrl('   ')).toBe('');
  });

  it('should preserve existing https:// and http:// protocols', () => {
    expect(normalizeVideoUrl('https://youtu.be/dQw4w9WgXcQ')).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(normalizeVideoUrl('http://youtube.com/watch?v=dQw4w9WgXcQ')).toBe('http://youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('should prepend https:// if protocol is missing', () => {
    expect(normalizeVideoUrl('youtu.be/dQw4w9WgXcQ')).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(normalizeVideoUrl('www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });
});

describe('getYouTubeEmbedUrl', () => {
  it('should return null for empty or invalid urls', () => {
    expect(getYouTubeEmbedUrl(undefined)).toBeNull();
    expect(getYouTubeEmbedUrl('')).toBeNull();
    expect(getYouTubeEmbedUrl('https://example.com/video')).toBeNull();
    expect(getYouTubeEmbedUrl('not a url')).toBeNull();
  });

  it('should extract video ID from standard youtube.com watch URLs', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('should extract video ID from shortened youtu.be URLs', () => {
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('should extract video ID from youtube shorts URLs', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('should extract video ID from embed URLs', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('should extract video ID from mobile m.youtube.com URLs', () => {
    expect(getYouTubeEmbedUrl('https://m.youtube.com/watch?v=dQw4w9WgXcQ'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('should extract timestamp offsets in seconds or combined units', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45s'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=45');
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=1m30s'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90');
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ?start=65'))
      .toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=65');
  });
});

describe('calculateEffectiveWeight', () => {
  it('should double the weight entered for 2 dumbbell equipment', () => {
    expect(calculateEffectiveWeight(25, '2 dumbbell')).toBe(50);
    expect(calculateEffectiveWeight(37.5, '2 dumbbell')).toBe(75);
    expect(calculateEffectiveWeight(0, '2 dumbbell')).toBe(0);
  });

  it('should calculate double the weight entered plus 45 lb bar for barbell equipment', () => {
    // 45 lb plate weight entered (one 45 on each side + 45 bar = 135 total)
    expect(calculateEffectiveWeight(45, 'barbell')).toBe(135);
    // 100 lb plate weight entered (two 45s + 10 = 100 on each side + 45 bar = 245 total)
    expect(calculateEffectiveWeight(100, 'barbell')).toBe(245);
    // 0 plate weight entered (empty 45 bar)
    expect(calculateEffectiveWeight(0, 'barbell')).toBe(45);
  });

  it('should return weight entered as is for cable and 1 dumbbell', () => {
    expect(calculateEffectiveWeight(60, 'cable')).toBe(60);
    expect(calculateEffectiveWeight(50, '1 dumbbell')).toBe(50);
  });

  it('should return weight entered as is when equipment is undefined or unspecified', () => {
    expect(calculateEffectiveWeight(135, undefined)).toBe(135);
    expect(calculateEffectiveWeight(100)).toBe(100);
  });

  it('should return 0 for bodyweight exercise with 0 weight and no equipment', () => {
    expect(calculateEffectiveWeight(0, undefined, true)).toBe(0);
  });
});

describe('calculate60DayVolumeData with equipment', () => {
  const refNow = new Date('2026-09-14T12:00:00Z');
  const dayMs = 24 * 60 * 60 * 1000;

  it('should properly apply equipment multipliers to volume calculations', () => {
    const userPlan: UserPlan = {
      userId: 'u1',
      Heavy: {},
      Light: {},
      Medium: {},
      exerciseMetadata: {
        'Dumbbell Press': { equipment: '2 dumbbell' },
        'Barbell Bench Press': { equipment: 'barbell' },
        'Cable Triceps Pushdown': { equipment: 'cable' },
        'One-Arm Dumbbell Row': { equipment: '1 dumbbell' },
      }
    };

    const workouts: Workout[] = [
      {
        id: '1',
        userId: 'u1',
        exerciseName: 'Dumbbell Press',
        intensity: 'Heavy',
        weight: 30, // 30 * 2 = 60 effective wt
        set1: 10,
        set2: 10,
        set3: 10, // 30 reps * 60 = 1800 lbs
        date: refNow.getTime() - (2 * dayMs),
      },
      {
        id: '2',
        userId: 'u1',
        exerciseName: 'Barbell Bench Press',
        intensity: 'Heavy',
        weight: 45, // (45 * 2) + 45 = 135 effective wt
        set1: 8,
        set2: 8,
        set3: 8, // 24 reps * 135 = 3240 lbs
        date: refNow.getTime() - (2 * dayMs),
      },
      {
        id: '3',
        userId: 'u1',
        exerciseName: 'Cable Triceps Pushdown',
        intensity: 'Heavy',
        weight: 50, // 50 effective wt
        set1: 10,
        set2: 10, // 20 reps * 50 = 1000 lbs
        date: refNow.getTime() - (2 * dayMs),
      },
      {
        id: '4',
        userId: 'u1',
        exerciseName: 'One-Arm Dumbbell Row',
        intensity: 'Heavy',
        weight: 40, // 40 effective wt
        set1: 10,
        set2: 10, // 20 reps * 40 = 800 lbs
        date: refNow.getTime() - (2 * dayMs),
      }
    ];

    const result = calculate60DayVolumeData(workouts, refNow, userPlan);

    // Total expected volume: 1800 + 3240 + 1000 + 800 = 6840 lbs
    expect(result.sessions.length).toBe(1);
    expect(result.sessions[0].totalVolume).toBe(6840);
    expect(result.stats.totalVolume).toBe(6840);

    const dbPress = result.sessions[0].exercises.find(e => e.exerciseName === 'Dumbbell Press');
    expect(dbPress?.effectiveWeight).toBe(60);
    expect(dbPress?.volume).toBe(1800);

    const bbBench = result.sessions[0].exercises.find(e => e.exerciseName === 'Barbell Bench Press');
    expect(bbBench?.effectiveWeight).toBe(135);
    expect(bbBench?.volume).toBe(3240);
  });
});

describe('isGoalAchieved', () => {
  const plan: UserPlan = {
    userId: 'u1',
    Heavy: {
      'Bench Press': { weight: 200, sets: 3, reps: '8' },
    },
    Light: {
      'Bench Press': { weight: 120, sets: 2, reps: '15' },
    },
    Medium: {
      'Bench Press': { weight: 150, sets: 3, reps: '12' },
      'Incline Dumbbell': { weight: 50, sets: 3, reps: '12' },
    }
  };

  it('should return false for Medium Bench Press when reps do not meet the single target of 12 across all 3 sets', () => {
    const workoutWith10Reps: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Medium',
      weight: 150,
      set1: 10,
      set2: 10,
      set3: 10,
      targetSets: 3,
      targetReps: '12',
      date: Date.now()
    };
    // Should NOT be achieved because 10 does not hit the target of 12
    expect(isGoalAchieved(workoutWith10Reps, plan)).toBe(false);
  });

  it('should return false if only 2 sets hit 12 and the third set misses', () => {
    const workoutMissedThirdSet: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Medium',
      weight: 150,
      set1: 12,
      set2: 12,
      set3: 10,
      targetSets: 3,
      targetReps: '12',
      date: Date.now()
    };
    expect(isGoalAchieved(workoutMissedThirdSet, plan)).toBe(false);
  });

  it('should return true when all 3 sets hit the single rep target of 12 or more', () => {
    const successfulWorkout: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Medium',
      weight: 150,
      set1: 12,
      set2: 12,
      set3: 12,
      targetSets: 3,
      targetReps: '12',
      date: Date.now()
    };
    expect(isGoalAchieved(successfulWorkout, plan)).toBe(true);
  });

  it('should use plan sets and reps target if workout document has outdated or missing targetSets', () => {
    const workoutWithStaleTargetSets: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Medium',
      weight: 150,
      set1: 12,
      set2: 12,
      // set3 not logged or 0
      set3: 0,
      targetSets: 2, // stale target sets on doc
      targetReps: '12',
      date: Date.now()
    };
    // The plan specifies 3 sets for Medium Bench Press, so missing set3 fails goal achieved
    expect(isGoalAchieved(workoutWithStaleTargetSets, plan)).toBe(false);
  });

  it('should return false for Medium Bench Press with 12, 12, 9 reps when plan specifies 12 reps, but true if evaluated without plan using doc targetReps 8', () => {
    const workout12_12_9: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Medium',
      weight: 150,
      set1: 12,
      set2: 12,
      set3: 9,
      targetSets: 2, // e.g. stale targetSets on doc
      targetReps: '8', // e.g. recorded targetReps on doc
      date: Date.now()
    };
    // With plan: Medium Bench Press target is 12 reps across 3 sets, so set 3 (9 reps) fails goal achieved
    expect(isGoalAchieved(workout12_12_9, plan)).toBe(false);
    // Without plan and without synthetic fallbacks: uses doc's recorded targetReps ('8'), so sets 12, 12, 9 all >= 8
    expect(isGoalAchieved(workout12_12_9, undefined)).toBe(true);
  });

  it('should return false if target sets are missing and sets are incomplete', () => {
    const incompleteWorkout: Workout = {
      userId: 'u1',
      exerciseName: 'Incline Dumbbell',
      intensity: 'Medium',
      weight: 50,
      set1: 12,
      set2: 11,
      set3: 10,
      date: Date.now()
    };
    expect(isGoalAchieved(incompleteWorkout, plan)).toBe(false);
  });

  it('should support 4 sets in a plan and evaluate goal achieved accurately', () => {
    const plan4Sets: UserPlan = {
      userId: 'u1',
      Heavy: {
        'Squat': { weight: 225, sets: 4, reps: '8' },
      },
      Light: {},
      Medium: {}
    };

    const workoutIncomplete: Workout = {
      userId: 'u1',
      exerciseName: 'Squat',
      intensity: 'Heavy',
      weight: 225,
      set1: 8,
      set2: 8,
      set3: 8,
      set4: 6,
      targetSets: 4,
      targetReps: '8',
      date: Date.now()
    };
    expect(isGoalAchieved(workoutIncomplete, plan4Sets)).toBe(false);
    expect(getWorkoutTotalReps(workoutIncomplete)).toBe(30);

    const workoutComplete: Workout = {
      userId: 'u1',
      exerciseName: 'Squat',
      intensity: 'Heavy',
      weight: 225,
      set1: 8,
      set2: 8,
      set3: 8,
      set4: 8,
      targetSets: 4,
      targetReps: '8',
      date: Date.now()
    };
    expect(isGoalAchieved(workoutComplete, plan4Sets)).toBe(true);
    expect(getWorkoutTotalReps(workoutComplete)).toBe(32);
  });

  it('should prioritize stored goalAchieved when present and fall back to isGoalAchieved when undefined', () => {
    const historicalWorkoutWithStoredFalse: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Heavy',
      weight: 200,
      set1: 8,
      set2: 8,
      set3: 8,
      goalAchieved: false, // Explicitly failed e.g. missed 4th planned set
      date: Date.now()
    };
    // Even though 3 sets of 8 would pass dynamic calculation against a 3-set plan,
    // the stored goalAchieved: false takes precedence via (workout.goalAchieved ?? isGoalAchieved(workout, plan))
    const resolvedStatus = historicalWorkoutWithStoredFalse.goalAchieved ?? isGoalAchieved(historicalWorkoutWithStoredFalse, plan);
    expect(resolvedStatus).toBe(false);

    const legacyWorkoutWithoutStoredField: Workout = {
      userId: 'u1',
      exerciseName: 'Bench Press',
      intensity: 'Heavy',
      weight: 200,
      set1: 8,
      set2: 8,
      set3: 8,
      date: Date.now()
    };
    // Falls back to isGoalAchieved, which returns true for 3 sets of 8
    const legacyResolved = legacyWorkoutWithoutStoredField.goalAchieved ?? isGoalAchieved(legacyWorkoutWithoutStoredField, plan);
    expect(legacyResolved).toBe(true);
  });
});

describe('filterLast60DaysWorkouts', () => {
  const refNow = new Date('2026-10-22T12:00:00Z');
  const dayMs = 24 * 60 * 60 * 1000;

  it('should include workouts within the last 60 days and exclude older workouts', () => {
    const workouts: Workout[] = [
      { id: '1', userId: 'u1', exerciseName: 'Squat', intensity: 'Heavy', weight: 200, set1: 8, date: refNow.getTime() - (10 * dayMs) },
      { id: '2', userId: 'u1', exerciseName: 'Squat', intensity: 'Heavy', weight: 200, set1: 8, date: refNow.getTime() - (59 * dayMs) },
      { id: '3', userId: 'u1', exerciseName: 'Squat', intensity: 'Heavy', weight: 200, set1: 8, date: refNow.getTime() - (65 * dayMs) }, // Outside 60 days
    ] as Workout[];

    const filtered = filterLast60DaysWorkouts(workouts, refNow);
    expect(filtered.length).toBe(2);
    expect(filtered.map(w => w.id)).toEqual(['1', '2']);
  });
});

describe('Session Duration & Rep Cadence Calculations', () => {
  it('should use 2 seconds per rep for heavy and 3 seconds per rep for light and medium', () => {
    expect(getRepDurationSeconds('Heavy')).toBe(2);
    expect(getRepDurationSeconds('Light')).toBe(3);
    expect(getRepDurationSeconds('Medium')).toBe(3);
  });

  const samplePlan: UserPlan = {
    userId: 'u1',
    Heavy: {
      'Bench Press': { weight: 200, sets: 3, reps: '8' },
    },
    Light: {
      'Bench Press': { weight: 120, sets: 2, reps: '15' },
    },
    Medium: {
      'Bench Press': { weight: 150, sets: 3, reps: '12' },
    },
    dayMetadata: {
      Heavy: { restPeriod: 90 },
      Light: { restPeriod: 90 },
      Medium: { restPeriod: 90 },
    }
  };

  it('should calculate forecast duration for Heavy (2s/rep) with inter-set rest', () => {
    // 3 sets x 8 reps = 24 reps @ 2s = 48s work
    // 3 sets has 2 rest intervals of 90s = 180s rest
    // Total forecast = 48s + 180s = 228s
    const result = calculateSessionDuration(samplePlan, 'Heavy');
    expect(result.secondsPerRep).toBe(2);
    expect(result.totalPlannedSets).toBe(3);
    expect(result.plannedWorkSeconds).toBe(48);
    expect(result.plannedRestSeconds).toBe(180);
    expect(result.forecastSeconds).toBe(228);
    expect(result.remainingSeconds).toBe(228);
    expect(result.completedSeconds).toBe(0);
    expect(result.percentComplete).toBe(0);
  });

  it('should calculate forecast duration for Light (3s/rep)', () => {
    // 2 sets x 15 reps = 30 reps @ 3s = 90s work
    // 2 sets has 1 rest interval of 90s = 90s rest
    // Total forecast = 90s + 90s = 180s
    const result = calculateSessionDuration(samplePlan, 'Light');
    expect(result.secondsPerRep).toBe(3);
    expect(result.totalPlannedSets).toBe(2);
    expect(result.plannedWorkSeconds).toBe(90);
    expect(result.plannedRestSeconds).toBe(90);
    expect(result.forecastSeconds).toBe(180);
    expect(result.remainingSeconds).toBe(180);
  });

  it('should calculate forecast duration for Medium (3s/rep)', () => {
    // 3 sets x 12 reps = 36 reps @ 3s = 108s work
    // 3 sets has 2 rest intervals of 90s = 180s rest
    // Total forecast = 108s + 180s = 288s
    const result = calculateSessionDuration(samplePlan, 'Medium');
    expect(result.secondsPerRep).toBe(3);
    expect(result.totalPlannedSets).toBe(3);
    expect(result.plannedWorkSeconds).toBe(108);
    expect(result.plannedRestSeconds).toBe(180);
    expect(result.forecastSeconds).toBe(288);
  });

  it('should dynamically update remaining and completed time as data is entered set-by-set', () => {
    // Heavy Bench: Set 1 (8 reps @ 2s = 16s + 90s rest = 106s)
    // Set 2 (8 reps @ 2s = 16s + 90s rest = 106s)
    // Set 3 (8 reps @ 2s = 16s + 0s rest = 16s)
    // Total forecast = 228s
    
    // User enters Set 1 (8 reps)
    const afterSet1 = calculateSessionDuration(samplePlan, 'Heavy', {
      'Bench Press': [8]
    });
    expect(afterSet1.completedSets).toBe(1);
    expect(afterSet1.completedWorkSeconds).toBe(16);
    expect(afterSet1.completedRestSeconds).toBe(0);
    expect(afterSet1.completedSeconds).toBe(16);
    expect(afterSet1.remainingWorkSeconds).toBe(32);
    expect(afterSet1.remainingRestSeconds).toBe(180);
    expect(afterSet1.remainingSeconds).toBe(212); // 32s work + 180s rest = 212s
    expect(afterSet1.percentComplete).toBe(33);

    // User enters Set 2 (8 reps)
    const afterSet2 = calculateSessionDuration(samplePlan, 'Heavy', {
      'Bench Press': [8, 8]
    });
    expect(afterSet2.completedSets).toBe(2);
    expect(afterSet2.completedWorkSeconds).toBe(32);
    expect(afterSet2.completedRestSeconds).toBe(90);
    expect(afterSet2.completedSeconds).toBe(122); // 32s work + 90s rest = 122s
    expect(afterSet2.remainingWorkSeconds).toBe(16);
    expect(afterSet2.remainingRestSeconds).toBe(90);
    expect(afterSet2.remainingSeconds).toBe(106); // 16s work + 90s rest = 106s
    expect(afterSet2.percentComplete).toBe(67);

    // User enters Set 3 (8 reps) -> Session completed!
    const afterSet3 = calculateSessionDuration(samplePlan, 'Heavy', {
      'Bench Press': [8, 8, 8]
    });
    expect(afterSet3.completedSets).toBe(3);
    expect(afterSet3.completedWorkSeconds).toBe(48);
    expect(afterSet3.completedRestSeconds).toBe(180);
    expect(afterSet3.completedSeconds).toBe(228);
    expect(afterSet3.remainingSeconds).toBe(0);
    expect(afterSet3.percentComplete).toBe(100);
  });

  it('should correctly handle multi-exercise sessions and additionalRest', () => {
    const multiPlan: UserPlan = {
      userId: 'u1',
      Heavy: {
        'Squat': { weight: 225, sets: 2, reps: '8' },
        'Bench Press': { weight: 185, sets: 2, reps: '8' },
      },
      Light: {},
      Medium: {},
      exerciseOrder: [{ exercise: 'Squat', position: 0 }, { exercise: 'Bench Press', position: 1 }],
      exerciseMetadata: {
        'Squat': { additionalRest: 30 } // 90 + 30 = 120s rest
      },
      dayMetadata: {
        Heavy: { restPeriod: 90 }
      }
    };

    // Squat: 2 sets x 8 reps @ 2s = 32s work. Rest = 120s
    // Bench: 2 sets x 8 reps @ 2s = 32s work. Rest = 90s
    // Sets in session:
    // Set 1 (Squat): 16s work + 120s rest
    // Set 2 (Squat): 16s work + 120s rest (transition to Bench)
    // Set 3 (Bench): 16s work + 90s rest
    // Set 4 (Bench): 16s work + 0s rest (last set)
    // Total planned work: 64s
    // Total planned rest: 120 + 120 + 90 = 330s
    // Total forecast = 64s + 330s = 394s
    const result = calculateSessionDuration(multiPlan, 'Heavy');
    expect(result.totalPlannedSets).toBe(4);
    expect(result.plannedWorkSeconds).toBe(64);
    expect(result.plannedRestSeconds).toBe(330);
    expect(result.forecastSeconds).toBe(394);
    expect(result.remainingSeconds).toBe(394);

    // Enter Squat sets
    const afterSquats = calculateSessionDuration(multiPlan, 'Heavy', {
      'Squat': [8, 8]
    });
    expect(afterSquats.completedSets).toBe(2);
    // Completed: Squat 1 (16s) + Rest 0 (120s) + Squat 2 (16s) = 152s
    expect(afterSquats.completedSeconds).toBe(152);
    // Remaining: Rest 1 (120s transition) + Bench 1 (16s) + Rest 2 (90s) + Bench 2 (16s) = 242s
    expect(afterSquats.remainingSeconds).toBe(242);
    expect(afterSquats.completedSeconds + afterSquats.remainingSeconds).toBe(394);
  });

  it('should ignore inactive exercises in userPlan', () => {
    const planWithInactive: UserPlan = {
      userId: 'u1',
      Heavy: {
        'Squat': { weight: 225, sets: 2, reps: '8' },
        'Paused Movement': { weight: 100, sets: 3, reps: '10' },
      },
      Light: {},
      Medium: {},
      exerciseMetadata: {
        'Paused Movement': { isInactive: true }
      }
    };

    const result = calculateSessionDuration(planWithInactive, 'Heavy');
    // Only Squat is active (2 sets)
    expect(result.totalPlannedSets).toBe(2);
  });
});

describe('formatDuration and formatClockTime', () => {
  it('should format seconds into readable strings', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(90)).toBe('1m 30s');
    expect(formatDuration(120)).toBe('2m');
    expect(formatDuration(3600)).toBe('1h');
    expect(formatDuration(3665)).toBe('1h 1m 5s');
  });

  it('should format seconds into digital clock time', () => {
    expect(formatClockTime(0)).toBe('00:00');
    expect(formatClockTime(45)).toBe('00:45');
    expect(formatClockTime(90)).toBe('01:30');
    expect(formatClockTime(3665)).toBe('1:01:05');
  });
});

describe('Progress Chart Y-Scaling calculations', () => {
  it('correctly scales points where largest value is 100 percent', () => {
    const rawWeights = [150, 180, 200];
    const maxVal = Math.max(...rawWeights);
    expect(maxVal).toBe(200);

    const scaled = rawWeights.map(w => Number(((w / maxVal) * 100).toFixed(1)));
    expect(scaled).toEqual([75.0, 90.0, 100.0]);
    // The largest value is exactly 100 percent
    expect(Math.max(...scaled)).toBe(100.0);
  });

  it('handles bodyweight rep progress scaling where largest rep count is 100 percent', () => {
    const repsList = [10, 15, 20];
    const maxReps = Math.max(...repsList);
    expect(maxReps).toBe(20);

    const scaled = repsList.map(r => Number(((r / maxReps) * 100).toFixed(1)));
    expect(scaled).toEqual([50.0, 75.0, 100.0]);
    expect(Math.max(...scaled)).toBe(100.0);
  });
});

