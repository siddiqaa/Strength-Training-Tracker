import React, { useState, useEffect } from 'react';
import { auth, db, handleFirestoreError } from '../lib/firebase';
import { doc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { UserPlan, Intensity, Workout, OperationType } from '../types';
import { SingleExerciseChart } from './ProgressChart';
import { RestTimerModal } from './RestTimerModal';
import { FormVideoModal } from './FormVideoModal';
import { Plus, AlertCircle, Video, Timer } from 'lucide-react';
import {
  isSameDay,
  isBWTarget,
  getWorkoutTotalReps,
  isGoalAchieved,
  isRestPausePlanTarget,
  getRestPausePeriod,
  GymClockConfig,
} from '../lib/workoutUtils';

interface PlanRowProps {
  exercise: string;
  target: any;
  intensity: Intensity;
  userPlan: UserPlan;
  workouts: Workout[];
  gymClockConfig?: GymClockConfig | null;
  onUpdateGymClock?: (config: GymClockConfig | null) => void;
}

const PlanRowComponent: React.FC<PlanRowProps> = ({ 
  exercise, 
  target, 
  intensity, 
  userPlan, 
  workouts, 
  gymClockConfig,
  onUpdateGymClock,
}) => {

  const isTargetBW = isBWTarget(exercise, intensity, userPlan) || !!target?.isBW;
  const isRestPause = isRestPausePlanTarget(target, intensity);
  const restPauseSeconds = getRestPausePeriod(userPlan);

  const [actualWt, setActualWt] = useState<string | number>(() => {
    if (isTargetBW) return 0;
    return target?.weight !== undefined ? target.weight : '';
  });
  const expectedSets = isRestPause ? 3 : (target?.sets !== undefined ? Number(target.sets) : 3);
  const [setsReps, setSetsReps] = useState<(string | number)[]>([]);
  const [rpe, setRpe] = useState<'E' | 'M' | 'H'>('M');
  const [isLogging, setIsLogging] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);

  const videoUrl = userPlan.exerciseMetadata?.[exercise]?.videoUrl?.trim();
  const equipment = userPlan.exerciseMetadata?.[exercise]?.equipment;
  const exerciseNotes = userPlan.exerciseMetadata?.[exercise]?.notes?.trim();

  const baseRest = userPlan.dayMetadata?.[intensity]?.restPeriod ?? 90;
  const additionalRest = userPlan.exerciseMetadata?.[exercise]?.additionalRest ?? 0;
  const restSeconds = baseRest + additionalRest;

  const [timerConfig, setTimerConfig] = useState<{
    seconds: number;
    mode: 'standard' | 'rest-pause';
    label?: string;
    nonce: number;
  }>({ seconds: restSeconds, mode: 'standard', nonce: 0 });

  const openTimer = (seconds: number, mode: 'standard' | 'rest-pause', label?: string) => {
    setTimerConfig(prev => ({ seconds, mode, label, nonce: prev.nonce + 1 }));
    setShowTimer(true);
  };

  const todayWorkout = React.useMemo(() => {
    return workouts.find(w => 
      w.exerciseName === exercise && 
      w.intensity === intensity && 
      isSameDay(w.date, new Date())
    );
  }, [workouts, exercise, intensity]);

  const lastWorkout = React.useMemo(() => {
    return workouts.find(w => w.exerciseName === exercise && w.intensity === intensity);
  }, [workouts, exercise, intensity]);

  const lastWorkoutWeight = lastWorkout ? lastWorkout.weight : null;
  const lastWorkoutRpe = lastWorkout ? lastWorkout.rpe : null;

  const intensityHistory = React.useMemo(() => {
    return workouts
      .filter(w => w.exerciseName === exercise && w.intensity === intensity)
      .sort((a, b) => b.date - a.date);
  }, [workouts, exercise, intensity]);

  const isStagnant = React.useMemo(() => {
    if (intensityHistory.length < 2) return false;
    const w = intensityHistory[0];
    const prev = intensityHistory[1];
    const weightSameOrLess = Number(w.weight) <= Number(prev.weight);
    const wTotal = getWorkoutTotalReps(w);
    const pTotal = getWorkoutTotalReps(prev);
    const repsSameOrLess = wTotal <= pTotal;
    return weightSameOrLess && repsSameOrLess;
  }, [intensityHistory]);

  const isSingleDay = React.useMemo(() => {
    let count = 0;
    (['Heavy', 'Light', 'Medium'] as const).forEach(int => {
      const exerciseNames = Object.keys(userPlan[int] || {});
      if (exerciseNames.includes(exercise)) {
        count++;
      }
    });
    return count === 1;
  }, [userPlan, exercise]);

  useEffect(() => {
    const numSets = Math.max(expectedSets, 1);
    if (todayWorkout) {
      if (!isTargetBW) {
        setActualWt(todayWorkout.weight !== undefined && todayWorkout.weight !== null ? todayWorkout.weight : (target?.weight ?? ''));
      } else {
        setActualWt(0);
      }
      const loaded: (string | number)[] = [];
      for (let i = 1; i <= numSets; i++) {
        const val = todayWorkout[`set${i}`];
        loaded.push(val !== undefined && val !== null && val !== 0 ? val : '');
      }
      for (let i = numSets + 1; ; i++) {
        const val = todayWorkout[`set${i}`];
        if (val !== undefined && val !== null && val !== 0) {
          loaded.push(val);
        } else {
          break;
        }
      }
      setSetsReps(loaded);
      setRpe(todayWorkout.rpe || 'M');
    } else {
      if (!isTargetBW) {
        setActualWt(target?.weight !== undefined ? target.weight : '');
      } else {
        setActualWt(0);
      }
      const emptySets = Array(numSets).fill('');
      setSetsReps(emptySets);
      setRpe('M');
    }
  }, [intensity, todayWorkout, isTargetBW, target?.weight, expectedSets, exercise]);

  const handleLog = async () => {
    if (!auth.currentUser) return;
    setIsLogging(true);
    try {
      const parsedWeight = isTargetBW ? 0 : (typeof actualWt === 'number' ? actualWt : (actualWt === '' ? 0 : Number(actualWt)));
      const safeWeight = isNaN(parsedWeight) ? 0 : parsedWeight;

      const numSetsToSave = isRestPause ? 3 : Math.max(expectedSets, setsReps.length, 2);
      const workoutData: any = {
        userId: auth.currentUser.uid,
        exerciseName: exercise,
        weight: safeWeight,
        intensity,
        targetWeight: isTargetBW ? 0 : (target?.weight !== undefined ? Number(target.weight) : safeWeight),
        targetReps: target?.reps !== undefined ? String(target.reps) : '',
        targetSets: isRestPause ? 3 : (target?.sets !== undefined ? Number(target.sets) : 0),
        rpe: rpe || 'M',
        date: serverTimestamp(),
        isBW: isTargetBW,
        setStyle: isRestPause ? 'rest-pause' : 'straight',
      };

      for (let i = 0; i < numSetsToSave; i++) {
        const setNum = i + 1;
        const raw = setsReps[i];
        const num = raw !== '' && raw !== undefined && raw !== null ? Number(raw) : 0;
        const safeReps = isNaN(num) ? 0 : num;
        if (setNum <= 2 || setNum <= expectedSets || safeReps > 0) {
          workoutData[`set${setNum}`] = safeReps;
        }
      }

      workoutData.goalAchieved = isGoalAchieved(workoutData as Workout, userPlan);

      if (todayWorkout?.id) {
        await setDoc(doc(db, 'workouts', todayWorkout.id), workoutData);
      } else {
        await addDoc(collection(db, 'workouts'), workoutData);
      }

      if (isRestPause) {
        const m1 = Number(setsReps[0]) || 0;
        const m2 = Number(setsReps[1]) || 0;
        const m3 = Number(setsReps[2]) || 0;
        if (m1 > 0 && m2 === 0 && m3 === 0) {
          openTimer(restPauseSeconds, 'rest-pause', 'RP → M2');
        } else if (m2 > 0 && m3 === 0) {
          openTimer(restPauseSeconds, 'rest-pause', 'RP → M3');
        } else {
          openTimer(restSeconds, 'standard');
        }
      } else {
        openTimer(restSeconds, 'standard');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'workouts');
    } finally {
      setIsLogging(false);
    }
  };
  
  const handleSaveTarget = async () => {
     if (!auth.currentUser || !userPlan) return;
     const path = `userPlans/${auth.currentUser.uid}`;
     try {
       const planRef = doc(db, 'userPlans', auth.currentUser.uid);
       const updated = {
         ...userPlan,
         [intensity]: {
           ...(userPlan[intensity] || {}),
           [exercise]: {
             weight: isTargetBW ? 0 : Number(actualWt),
             sets: expectedSets,
             reps: target.reps,
             ...(isTargetBW ? { isBW: true } : {}),
             ...(target?.setStyle ? { setStyle: target.setStyle } : {}),
           }
         }
       };
       delete (updated as any).globalOrder;
       delete (updated as any).order;
       await setDoc(planRef, updated);
     } catch (error) {
       handleFirestoreError(error, OperationType.WRITE, path);
     }
  };

  const targetRepsNum = parseInt(String(target?.reps ?? ''), 10) || 0;
  const rpTotalReps = isRestPause
    ? [0, 1, 2].reduce((sum, idx) => sum + (Number(setsReps[idx]) || 0), 0)
    : 0;
  const rpTargetMet = isRestPause && targetRepsNum > 0 && rpTotalReps >= targetRepsNum;

  const isDiff = !isTargetBW && Number(actualWt) !== target.weight;

  let calcWeight = null;
  const heavyPlanWeight = userPlan['Heavy']?.[exercise]?.weight;
  
  if (!isTargetBW && (intensity === 'Light' || intensity === 'Medium') && heavyPlanWeight !== undefined) {
    if (intensity === 'Light') {
      calcWeight = Math.round(heavyPlanWeight * 0.6);
    } else if (intensity === 'Medium') {
      calcWeight = Math.round(heavyPlanWeight * 0.75);
    }
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col md:grid md:grid-cols-12 gap-4 items-center hover:border-zinc-700 transition-colors relative hover:z-20">
      <div className="flex items-center justify-between w-full md:contents">
        <div className="md:col-span-3 w-full font-bold text-white text-base md:text-sm flex flex-col">
          <div className="flex items-center gap-2 truncate">
            <span 
              className={`truncate transition-all ${
                todayWorkout 
                  ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40 px-2 py-0.5 rounded-md font-extrabold shadow-sm' 
                  : 'text-white'
              }`} 
              title={exercise}
            >
              <span className="md:hidden">
                {exercise.slice(0, 12)}
              </span>
              <span className="hidden md:inline">
                {exercise}
              </span>
            </span>
            {isSingleDay && <span title="One Day a Week Only" className="flex items-center"><AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0" /></span>}
            {isRestPause && (
              <span
                className="text-[9px] font-black uppercase tracking-wider text-cyan-300 bg-cyan-500/15 border border-cyan-500/35 px-1.5 py-0.5 rounded flex-shrink-0"
                title={`Doggcrapp Rest-Pause: 3 mini-sets targeting ${target?.reps || '15'} total reps (${restPauseSeconds}s intra-set pause)`}
              >
                DC RP
              </span>
            )}
            {videoUrl && (
              <button
                type="button"
                onClick={() => setShowVideoModal(true)}
                className="inline-flex items-center justify-center p-1.5 rounded-lg text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 transition-all active:scale-95 flex-shrink-0 cursor-pointer"
                title="Watch exercise form review video"
                aria-label={`Watch form review video for ${exercise}`}
              >
                <Video className="w-3.5 h-3.5" />
              </button>
            )}
            {equipment && (
              <span className="text-[9px] font-mono text-zinc-400 bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded capitalize flex-shrink-0" title={`Equipment: ${equipment}`}>
                {equipment}
              </span>
            )}
          </div>
          {todayWorkout && (
            <div className="mt-1">
              <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded border border-orange-500/20">
                <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse"></span>
                Logged Today
              </span>
            </div>
          )}
          {exerciseNotes && (
            <div 
              className="hidden md:block mt-1 relative group/note cursor-help"
              title={exerciseNotes}
            >
              <p className="text-[10px] text-zinc-400 hover:text-zinc-200 font-medium leading-tight italic line-clamp-2 transition-colors">
                {exerciseNotes}
              </p>

              <div 
                role="tooltip"
                className="pointer-events-none absolute left-0 bottom-full mb-1.5 z-50 hidden group-hover/note:block w-80 max-w-sm p-3 bg-zinc-900/95 backdrop-blur-md border border-zinc-700/90 rounded-xl shadow-2xl text-[11px] text-zinc-200 font-normal leading-relaxed whitespace-pre-wrap break-words"
              >
                <div className="text-[9px] font-black uppercase tracking-widest text-orange-400 mb-1 flex items-center gap-1">
                  <span>Exercise Note</span>
                </div>
                {exerciseNotes}
              </div>
            </div>
          )}
        </div>
        
        <div className="md:col-span-2 flex flex-col items-center justify-center font-mono text-xs md:text-sm bg-zinc-900/80 py-1.5 md:py-2 px-2 md:px-3 rounded-xl border border-zinc-800">
          <div className="flex items-center justify-center">
            {isTargetBW ? (
              <span className="text-orange-400 font-bold" title="Plan (Bodyweight)">BW</span>
            ) : (
              <span className="text-white" title="Plan">{target.weight}</span>
            )}
            <span className="text-zinc-600 mx-1 md:mx-1.5">/</span>
            <span 
              className={`px-1 rounded ${
                isStagnant 
                  ? 'bg-cyan-400 text-zinc-950 font-bold' 
                  : lastWorkoutRpe === 'E' ? 'text-green-500 font-bold' :
                    lastWorkoutRpe === 'M' ? 'text-yellow-500 font-bold' :
                    lastWorkoutRpe === 'H' ? 'text-red-500 font-bold' :
                    'text-zinc-400'
              }`} 
              title="Last"
            >
              {lastWorkoutWeight !== null ? (isTargetBW || lastWorkout?.isBW ? 'BW' : lastWorkoutWeight) : '-'}
            </span>
            {calcWeight !== null && !isTargetBW && (
              <>
                <span className="text-zinc-600 mx-1 md:mx-1.5">/</span>
                <span className="text-black bg-zinc-300 px-1 rounded" title="Calculated">{calcWeight}</span>
              </>
            )}
          </div>
          {!isTargetBW && equipment && (equipment === 'barbell' || equipment === '2 dumbbell') && (
            <span className="text-[10px] md:text-xs text-zinc-400 font-mono font-medium mt-0.5" title={equipment === 'barbell' ? 'Effective: Plate wt x 2 + 45 lb bar' : 'Effective: Dumbbell wt x 2'}>
              {equipment === 'barbell' ? `eff: ${(Number(target.weight || 0) * 2) + 45} lb` : `eff: ${Number(target.weight || 0) * 2} lb`}
            </span>
          )}
        </div>
      </div>
      
      <div className="md:col-span-5 w-full flex flex-row gap-2 md:gap-1 justify-between md:justify-center items-center bg-zinc-900/40 md:bg-transparent p-3 md:p-0 rounded-xl md:rounded-none">
        {isTargetBW ? (
          <div className="w-16 md:w-14 bg-zinc-950 md:bg-zinc-900 border border-orange-500/40 rounded-lg py-2 px-1 text-center text-orange-400 font-mono font-bold text-sm shadow-sm select-none" title="Actual Weight (Bodyweight)">
            BW
          </div>
        ) : (
          <input type="number" step="any" value={actualWt} onChange={e => setActualWt(e.target.value === '' ? '' : Number(e.target.value))} className="w-16 md:w-14 bg-zinc-950 md:bg-zinc-900 border border-zinc-700 rounded-lg py-2 px-1 text-center text-white font-mono focus:border-orange-500 outline-none text-sm" title="Actual Weight" />
        )}
        
        <span className="text-zinc-600 font-black px-1 hidden md:flex items-center">|</span>
        
        <div className="flex items-center gap-1.5 md:gap-2">
          {isRestPause ? (
            <div className="flex flex-wrap items-center gap-1">
              {[0, 1, 2].map((i) => {
                const setNum = i + 1;
                const val = setsReps[i] !== undefined && setsReps[i] !== null ? setsReps[i] : '';
                return (
                  <React.Fragment key={setNum}>
                    {i > 0 && <span className="text-cyan-500/70 font-mono text-xs font-black">+</span>}
                    <input
                      type="number"
                      min="0"
                      placeholder={`M${setNum}`}
                      value={val}
                      onChange={e => {
                        const nextVal = e.target.value === '' ? '' : Number(e.target.value);
                        const next = [...setsReps];
                        while (next.length < 3) next.push('');
                        next[i] = nextVal;
                        setSetsReps(next);
                      }}
                      className="w-11 md:w-12 bg-zinc-950 md:bg-zinc-900 border border-cyan-500/35 rounded-lg py-2 px-1 text-center text-white placeholder:text-zinc-600 font-mono focus:border-cyan-400 outline-none text-sm"
                      title={`Mini-set ${setNum} Reps`}
                    />
                  </React.Fragment>
                );
              })}
              <span
                className={`ml-0.5 px-1.5 py-1 rounded-md font-mono text-[11px] font-black border whitespace-nowrap ${
                  rpTargetMet
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-zinc-900 text-cyan-300 border-zinc-700'
                }`}
                title={`Total reps across mini-sets (target: ${target?.reps || '-'})`}
              >
                ={rpTotalReps}/{target?.reps || '?'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 md:gap-1">
              {Array.from({ length: Math.max(expectedSets, setsReps.length, 1) }, (_, i) => {
                const setNum = i + 1;
                const val = setsReps[i] !== undefined && setsReps[i] !== null ? setsReps[i] : '';
                return (
                  <input
                    key={setNum}
                    type="number"
                    value={val}
                    onChange={e => {
                      const nextVal = e.target.value === '' ? '' : Number(e.target.value);
                      const next = [...setsReps];
                      while (next.length < i) next.push('');
                      next[i] = nextVal;
                      setSetsReps(next);
                    }}
                    className="w-12 md:w-14 bg-zinc-950 md:bg-zinc-900 border border-zinc-700 rounded-lg py-2 px-1 text-center text-white font-mono focus:border-orange-500 outline-none text-sm"
                    title={`Set ${setNum} Reps`}
                  />
                );
              })}
            </div>
          )}
            
          <div className="flex items-center p-0.5 bg-zinc-950 md:bg-zinc-900 rounded-lg border border-zinc-700 ml-1 md:ml-0">
            {(['E', 'M', 'H'] as const).map(level => (
              <button
                key={level}
                onClick={() => setRpe(level)}
                className={`w-[26px] h-[34px] md:w-6 md:h-8 rounded md:rounded-md text-[10px] font-black transition-colors flex items-center justify-center ${
                  rpe === level 
                    ? level === 'E' ? 'bg-green-500 text-white' : level === 'M' ? 'bg-yellow-500 text-black' : 'bg-red-500 text-white'
                    : 'text-zinc-500 hover:text-white hover:bg-zinc-800'
                }`}
                title={`RPE ${level === 'E' ? 'Easy' : level === 'M' ? 'Medium' : 'Hard'}`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>
      </div>
      
      <div className="md:col-span-2 w-full flex flex-col gap-2">
        {exerciseNotes && (
          <div 
            className="md:hidden p-2.5 bg-orange-500/5 border-l-2 border-orange-500/20 rounded-r-xl mb-1"
            title={exerciseNotes}
          >
            <p className="text-[11px] text-zinc-300 font-medium leading-relaxed italic whitespace-pre-wrap">
              {exerciseNotes}
            </p>
          </div>
        )}
        <div className="flex flex-row md:flex-col gap-2">
          <button onClick={handleLog} disabled={isLogging} className="flex-1 bg-white text-black text-[10px] font-black uppercase tracking-widest py-3 md:py-2.5 rounded-xl hover:bg-orange-500 hover:text-white transition-colors flex justify-center items-center gap-1 active:scale-95 disabled:opacity-50">
            {isLogging ? '...' : <><Plus className="w-3 h-3"/> Log</>}
          </button>
          {isRestPause && (
            <button
              type="button"
              onClick={() => {
                const m1 = Number(setsReps[0]) || 0;
                const m2 = Number(setsReps[1]) || 0;
                const m3 = Number(setsReps[2]) || 0;
                const label = m1 > 0 && m2 === 0 && m3 === 0
                  ? 'RP → M2'
                  : m2 > 0 && m3 === 0
                    ? 'RP → M3'
                    : 'Rest-Pause';
                openTimer(restPauseSeconds, 'rest-pause', label);
              }}
              className="flex-1 bg-cyan-500/15 text-cyan-300 text-[10px] font-black uppercase tracking-widest py-3 md:py-1.5 px-2 rounded-xl md:rounded-lg hover:bg-cyan-500 hover:text-zinc-950 transition-colors border border-cyan-500/35 flex justify-center items-center gap-1 active:scale-95 whitespace-nowrap"
              title={`Start ${restPauseSeconds}s intra-set Rest-Pause countdown`}
            >
              <Timer className="w-3 h-3" /> RP {restPauseSeconds}s
            </button>
          )}
          {isDiff && (
            <button onClick={handleSaveTarget} className="flex-1 bg-zinc-800 text-blue-400 text-[10px] font-black uppercase tracking-widest py-3 md:py-1.5 rounded-xl md:rounded-lg hover:bg-blue-500 hover:text-white transition-colors border border-zinc-700 hover:border-blue-500 active:scale-95">
              Update Plan
            </button>
          )}
        </div>
      </div>

      {/* Individual Exercise Progress Chart below the Log button */}
      <div className="w-full md:col-span-12 mt-2 pt-3 border-t border-zinc-900">
        <SingleExerciseChart
          exerciseName={exercise}
          workouts={workouts}
          userPlan={userPlan}
          embedded={true}
        />
      </div>

      <RestTimerModal
        isOpen={showTimer}
        onClose={() => setShowTimer(false)}
        restSeconds={timerConfig.seconds}
        timerMode={timerConfig.mode}
        timerLabel={timerConfig.label}
        triggerKey={timerConfig.nonce}
        exerciseName={exercise}
        intensity={intensity}
        gymClockConfig={gymClockConfig}
        onUpdateGymClock={onUpdateGymClock}
      />

      {videoUrl && (
        <FormVideoModal
          isOpen={showVideoModal}
          onClose={() => setShowVideoModal(false)}
          exerciseName={exercise}
          videoUrl={videoUrl}
          notes={userPlan.exerciseMetadata?.[exercise]?.notes}
        />
      )}
    </div>
  );
};

export const PlanRow = React.memo(PlanRowComponent);
