import { Workout, ExerciseOrderItem, Intensity, UserPlan, ExerciseEquipment, PlannedSet } from '../../types';

export { type ExerciseOrderItem };

/**
 * Normalizes exercise order objects ({exercise, position}) into a cleanly ordered list of exercise names based on position index.
 */
export function getOrderedExerciseNames(
  orderData?: ExerciseOrderItem[] | any,
  allActiveExercises: string[] = []
): string[] {
  const tupleList: { name: string; pos: number }[] = [];
  const processedNames = new Set<string>();

  if (Array.isArray(orderData)) {
    orderData.forEach((item, idx) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const name = item.exercise || item.name;
        const pos = typeof item.position === 'number' ? item.position : idx;
        if (name && typeof name === 'string') {
          tupleList.push({ name, pos });
          processedNames.add(name);
        }
      } else if (typeof item === 'string') {
        tupleList.push({ name: item, pos: idx });
        processedNames.add(item);
      } else if (Array.isArray(item)) {
        if (typeof item[0] === 'string' && typeof item[1] === 'number') {
          tupleList.push({ name: item[0], pos: item[1] });
          processedNames.add(item[0]);
        } else if (typeof item[0] === 'number' && typeof item[1] === 'string') {
          tupleList.push({ name: item[1], pos: item[0] });
          processedNames.add(item[1]);
        }
      }
    });
  }

  tupleList.sort((a, b) => a.pos - b.pos);
  const orderedNames = tupleList.map(t => t.name);
  const missing = allActiveExercises.filter(ex => !processedNames.has(ex));
  return [...orderedNames, ...missing];
}

/**
 * Converts an ordered array of exercise names into explicit position objects: { exercise: exerciseName, position: positionIndex }.
 */
export function createExerciseOrderItems(exercises: string[]): ExerciseOrderItem[] {
  return exercises.map((name, index) => ({ exercise: name, position: index }));
}

/**
 * Alias for createExerciseOrderItems for backward compatibility in imports.
 */
export function createExerciseOrderTuples(exercises: string[]): ExerciseOrderItem[] {
  return createExerciseOrderItems(exercises);
}

export const DEFAULT_REST_PAUSE_SECONDS = 20;
export const MIN_REST_PAUSE_SECONDS = 15;
export const MAX_REST_PAUSE_SECONDS = 30;

/**
 * Returns the clamped intra-set Rest-Pause duration in seconds for Light days (15-30s, default 20s).
 */
export function getRestPausePeriod(userPlan?: UserPlan): number {
  const raw = userPlan?.dayMetadata?.Light?.restPausePeriod;
  if (typeof raw !== 'number' || Number.isNaN(raw)) {
    return DEFAULT_REST_PAUSE_SECONDS;
  }
  return Math.max(MIN_REST_PAUSE_SECONDS, Math.min(MAX_REST_PAUSE_SECONDS, Math.round(raw)));
}

/**
 * Checks if a planned exercise target uses Doggcrapp Rest-Pause mode (Light days only).
 */
export function isRestPausePlanTarget(target?: PlannedSet, intensity?: Intensity): boolean {
  return intensity === 'Light' && target?.setStyle === 'rest-pause';
}

/**
 * Checks if a logged workout entry was performed as a Doggcrapp Rest-Pause set.
 * Historical logs without `setStyle` remain straight sets for backward compatibility.
 */
export function isRestPauseWorkout(workout: Workout): boolean {
  return workout.setStyle === 'rest-pause';
}

/**
 * Formats Rest-Pause mini-set reps as "M1+M2+M3" (trimming trailing unentered mini-sets).
 */
export function formatRestPauseReps(workout: Workout): string {
  const s1 = Number(workout.set1) || 0;
  const s2 = Number(workout.set2) || 0;
  const s3 = Number(workout.set3) || 0;
  if (s3 > 0) return `${s1}+${s2}+${s3}`;
  if (s2 > 0) return `${s1}+${s2}`;
  return `${s1}`;
}

function findPlanTarget(workout: Workout, userPlan?: UserPlan): PlannedSet | undefined {
  let planTarget: PlannedSet | undefined = userPlan?.[workout.intensity]?.[workout.exerciseName];
  if (!planTarget && userPlan?.[workout.intensity]) {
    const dayPlan = userPlan[workout.intensity];
    const trimmed = workout.exerciseName?.trim().toLowerCase();
    for (const [name, target] of Object.entries(dayPlan)) {
      if (name.trim().toLowerCase() === trimmed) {
        planTarget = target;
        break;
      }
    }
  }
  return planTarget;
}

/**
 * Calculates if the goal was achieved for a workout entry.
 * For Doggcrapp Rest-Pause sets, goal is achieved when cumulative reps across mini-sets meet or exceed target reps.
 * For straight sets, goal is achieved when every set meets or exceeds target reps.
 */
export function isGoalAchieved(workout: Workout, userPlan?: UserPlan): boolean {
  const planTarget = findPlanTarget(workout, userPlan);

  if (isRestPauseWorkout(workout)) {
    const rawTargetReps =
      planTarget?.setStyle === 'rest-pause'
        ? (planTarget.reps ?? workout.targetReps)
        : (workout.targetReps ?? planTarget?.reps);
    if (rawTargetReps === undefined || rawTargetReps === null || String(rawTargetReps).trim() === '') {
      return false;
    }
    const targetRepsValue = parseInt(String(rawTargetReps).trim(), 10);
    if (isNaN(targetRepsValue) || targetRepsValue <= 0) {
      return false;
    }
    return getWorkoutTotalReps(workout) >= targetRepsValue;
  }

  const explicitTargetSets = planTarget?.sets && Number(planTarget.sets) > 0
    ? Number(planTarget.sets)
    : (workout.targetSets && Number(workout.targetSets) > 0 ? Number(workout.targetSets) : 0);

  let highestLoggedSet = 0;
  Object.keys(workout).forEach(k => {
    const match = k.match(/^set(\d+)$/);
    if (match && Number(workout[k]) > 0) {
      highestLoggedSet = Math.max(highestLoggedSet, Number(match[1]));
    }
  });

  const targetSets = highestLoggedSet > 0 ? Math.max(explicitTargetSets, highestLoggedSet) : explicitTargetSets;
  if (targetSets <= 0) {
    return false;
  }

  const rawTargetReps = planTarget?.reps ?? workout.targetReps;
  if (rawTargetReps === undefined || rawTargetReps === null || String(rawTargetReps).trim() === '') {
    return false;
  }

  const targetRepsValue = parseInt(String(rawTargetReps).trim(), 10);
  if (isNaN(targetRepsValue) || targetRepsValue <= 0) {
    return false;
  }

  for (let i = 1; i <= targetSets; i++) {
    const setReps = Number(workout[`set${i}`]) || 0;
    if (setReps < targetRepsValue) {
      return false;
    }
  }

  return true;
}

/**
 * Checks if an exercise has Bodyweight (BW) as its target weight.
 */
export function isBWTarget(
  exerciseName?: string, 
  intensity?: Intensity, 
  userPlan?: UserPlan, 
  workout?: Workout
): boolean {
  if (workout?.isBW) return true;
  if (!exerciseName) return false;
  if (userPlan && intensity && userPlan[intensity]?.[exerciseName]?.isBW) return true;
  if (userPlan) {
    if (userPlan.Heavy?.[exerciseName]?.isBW) return true;
    if (userPlan.Light?.[exerciseName]?.isBW) return true;
    if (userPlan.Medium?.[exerciseName]?.isBW) return true;
  }
  return false;
}

/**
 * Gets the total reps logged for a workout entry across completed sets.
 */
export function getWorkoutTotalReps(workout: Workout): number {
  let total = 0;
  for (let i = 1; ; i++) {
    const key = `set${i}`;
    if (key in workout && workout[key] !== undefined && workout[key] !== null) {
      total += Number(workout[key]) || 0;
    } else {
      const hasHigher = Object.keys(workout).some(k => {
        const match = k.match(/^set(\d+)$/);
        return match && Number(match[1]) > i && workout[k] !== undefined && workout[k] !== null && workout[k] !== '';
      });
      if (!hasHigher) break;
    }
  }
  return total;
}

/**
 * Gets the plot value for a workout entry.
 * For exercises with BW as the target weight, plot the total completed reps.
 * Otherwise returns the logged weight.
 */
export function getWorkoutPlotValue(
  workout: Workout, 
  userPlan?: UserPlan
): number {
  const isBw = isBWTarget(workout.exerciseName, workout.intensity, userPlan, workout);
  if (isBw) {
    return getWorkoutTotalReps(workout);
  }
  return workout.weight;
}

/**
 * Calculates the effective total weight lifted based on exercise equipment:
 * - '2 dumbbell': double the weight entered (W * 2)
 * - 'barbell': double the weight entered (plate weight) plus 45 lb barbell (W * 2 + 45)
 * - 'cable' | '1 dumbbell' | undefined: weight entered as is (W)
 */
export function calculateEffectiveWeight(
  enteredWeight: number | undefined,
  equipment?: ExerciseEquipment | string,
  isBW?: boolean
): number {
  const w = Number(enteredWeight) || 0;
  if (isBW && w === 0 && !equipment) {
    return 0;
  }
  switch (equipment) {
    case '2 dumbbell':
      return w * 2;
    case 'barbell':
      return (w * 2) + 45;
    case 'cable':
    case '1 dumbbell':
    default:
      return w;
  }
}

/**
 * Normalizes a video URL to guarantee a valid web protocol.
 */
export function normalizeVideoUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Parses a YouTube video URL and returns a privacy-enhanced embed URL for iframes.
 */
export function getYouTubeEmbedUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const regExp = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/i;
  const match = trimmed.match(regExp);

  if (match && match[1]) {
    const videoId = match[1];
    let startParam = '';
    const timeMatch = trimmed.match(/[?&](?:t|start)=([0-9hms]+)/i);
    if (timeMatch && timeMatch[1]) {
      const timeStr = timeMatch[1].toLowerCase();
      let seconds = 0;
      if (timeStr.includes('h') || timeStr.includes('m') || timeStr.includes('s')) {
        const h = timeStr.match(/(\d+)h/);
        const m = timeStr.match(/(\d+)m/);
        const s = timeStr.match(/(\d+)s/);
        if (h) seconds += parseInt(h[1], 10) * 3600;
        if (m) seconds += parseInt(m[1], 10) * 60;
        if (s) seconds += parseInt(s[1], 10);
      } else {
        seconds = parseInt(timeStr, 10) || 0;
      }
      if (seconds > 0) {
        startParam = `?start=${seconds}`;
      }
    }
    return `https://www.youtube-nocookie.com/embed/${videoId}${startParam}`;
  }

  return null;
}
