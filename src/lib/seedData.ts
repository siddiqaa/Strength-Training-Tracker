import { auth, db, handleFirestoreError } from './firebase';
import { doc, collection, writeBatch, Timestamp } from 'firebase/firestore';
import { UserPlan, Intensity, OperationType } from '../types';
import { getOrderedExerciseNames } from './workoutUtils';

export async function generateSampleData(userPlan: UserPlan): Promise<void> {
  if (!auth.currentUser || !userPlan) return;
  try {
    const batch = writeBatch(db);
    const userId = auth.currentUser.uid;
    
    for (let week = 0; week < 4; week++) {
      const days = [
        { int: 'Heavy' as Intensity, dayOffset: 0 },
        { int: 'Light' as Intensity, dayOffset: 2 },
        { int: 'Medium' as Intensity, dayOffset: 4 }
      ];
      
      for (const { int, dayOffset } of days) {
        const plan = userPlan[int] || {};
        const planExerciseKeys = Object.keys(plan).filter(ex => !userPlan.exerciseMetadata?.[ex]?.isInactive);
        const allExercises = getOrderedExerciseNames(
          userPlan.exerciseOrder,
          planExerciseKeys
        ).filter(ex => planExerciseKeys.includes(ex));
        
        const date = new Date();
        date.setDate(date.getDate() - (4 - week) * 7 + dayOffset);
        
        for (const exercise of allExercises) {
          const target: any = (plan as any)[exercise] || {};
          const expectedSets = target.sets || 3;
          const targetReps = parseInt(target.reps) || (int === 'Medium' ? 12 : (int === 'Light' ? 15 : 8));
          const isTargetBW = !!target.isBW;
          
          let baseWeight = isTargetBW ? 0 : target.weight;
          if (!isTargetBW && (baseWeight === undefined || isNaN(baseWeight))) {
            const heavyWeight = userPlan['Heavy']?.[exercise]?.weight;
            if (heavyWeight !== undefined && !isNaN(heavyWeight)) {
              if (int === 'Light') baseWeight = Math.round(heavyWeight * 0.6);
              if (int === 'Medium') baseWeight = Math.round(heavyWeight * 0.75);
            }
          }
          if (!isTargetBW && (baseWeight === undefined || isNaN(baseWeight))) baseWeight = 50;
          
          const isStagnantPair = (exercise.charCodeAt(0) + int.charCodeAt(0)) % 3 === 0;
          const weightDiff = isTargetBW ? 0 : (isStagnantPair ? -5 : (week - 3) * 2.5); 
          
          const rpeOptions: ('E' | 'M' | 'H')[] = ['E', 'M', 'H'];
          const randomRpe = rpeOptions[Math.floor(Math.random() * rpeOptions.length)];

          const docRef = doc(collection(db, 'workouts'));
          const workoutSeed: any = {
            userId,
            exerciseName: exercise,
            weight: isTargetBW ? 0 : Math.max(0, baseWeight + weightDiff),
            intensity: int,
            targetWeight: isTargetBW ? 0 : (target.weight !== undefined ? target.weight : baseWeight),
            targetReps: target.reps || '8',
            targetSets: expectedSets,
            rpe: randomRpe,
            date: Timestamp.fromDate(date),
            isBW: isTargetBW,
          };
          const count = Math.max(expectedSets, 2);
          for (let s = 1; s <= count; s++) {
            workoutSeed[`set${s}`] = targetReps;
          }
          workoutSeed.goalAchieved = true;
          batch.set(docRef, workoutSeed);
        }
      }
    }
    
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
  }
}
