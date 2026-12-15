/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Intensity = 'Heavy' | 'Light' | 'Medium';

export type SetStyle = 'straight' | 'rest-pause';

export interface PlannedSet {
  weight: number;
  sets: number;
  reps: string;
  isBW?: boolean;
  setStyle?: SetStyle;
}

export type DayPlan = Record<string, PlannedSet>;

export const MUSCLE_GROUPS = [
  'Chest',
  'Shoulders',
  'Quads',
  'Back',
  'Biceps',
  'Triceps',
  'Hamstrings/Glutes',
  'Abs',
] as const;

export type MuscleGroup = typeof MUSCLE_GROUPS[number];
export type PushPull = 'Push' | 'Pull';

export const EXERCISE_EQUIPMENT_OPTIONS = [
  '2 dumbbell',
  'barbell',
  'cable',
  '1 dumbbell',
] as const;

export type ExerciseEquipment = typeof EXERCISE_EQUIPMENT_OPTIONS[number];

export interface ExerciseMetadata {
  muscleGroup?: MuscleGroup;
  pushPull?: PushPull;
  notes?: string;
  additionalRest?: number;
  videoUrl?: string;
  equipment?: ExerciseEquipment;
  isInactive?: boolean;
}

export interface DayMetadata {
  restPeriod?: number;
  restPausePeriod?: number;
}

export interface ExerciseOrderItem {
  exercise: string;
  position: number;
}

export interface UserPlan {
  id?: string;
  userId: string;
  Heavy: DayPlan;
  Light: DayPlan;
  Medium: DayPlan;
  exerciseOrder?: ExerciseOrderItem[];
  exerciseMetadata?: Record<string, ExerciseMetadata>;
  dayMetadata?: {
    Heavy?: DayMetadata;
    Light?: DayMetadata;
    Medium?: DayMetadata;
  };
}

export interface Workout {
  id?: string;
  userId: string;
  date: any; // Firestore Timestamp
  exerciseName: string;
  weight: number;
  set1: number;
  set2: number;
  set3?: number;
  set4?: number;
  set5?: number;
  set6?: number;
  set7?: number;
  set8?: number;
  set9?: number;
  set10?: number;
  [key: string]: any;
  intensity: Intensity;
  notes?: string;
  targetWeight?: number;
  targetReps?: string;
  targetSets?: number;
  rpe?: 'E' | 'M' | 'H';
  isBW?: boolean;
  goalAchieved?: boolean;
  setStyle?: SetStyle;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}
