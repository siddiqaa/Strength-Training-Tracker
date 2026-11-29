/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { auth, db, handleFirestoreError } from '../lib/firebase';
import { doc, onSnapshot, setDoc, collection, query, where, writeBatch } from 'firebase/firestore';
import { UserPlan, Intensity, Workout, OperationType } from '../types';
import { PlanEditor } from './PlanEditor';
import { WorkoutHistory } from './WorkoutHistory';
import { IntensityChart } from './IntensityChart';
import { VolumeChart } from './VolumeChart';
import { LogManager } from './LogManager';
import { SessionDurationTracker } from './SessionDurationTracker';
import { PlanRow } from './PlanRow';
import { generateSampleData as runSampleDataSeed } from '../lib/seedData';
import { Database, FileJson, Download } from 'lucide-react';
import { calculateShowDeloadBadge, getLastDeloadPeriod, formatDeloadPeriod, getOrderedExerciseNames, createExerciseOrderItems, parseWorkoutDate, calculateSessionDuration } from '../lib/workoutUtils';

interface DashboardProps {
  onRegisterExport?: (exportFn: () => void) => void;
}

export function Dashboard({ onRegisterExport }: DashboardProps) {
  const [userPlan, setUserPlan] = useState<UserPlan | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [intensity, setIntensity] = useState<Intensity>('Heavy');
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<'data' | 'progress' | 'editor' | 'logs'>('data');
  const [enteredRepsByExercise, setEnteredRepsByExercise] = useState<Record<string, (string | number)[]>>({});

  const handleIntensityChange = (tier: Intensity) => {
    setIntensity(tier);
    setEnteredRepsByExercise({});
  };

  const handleRepsChange = React.useCallback((exercise: string, reps: (string | number)[]) => {
    setEnteredRepsByExercise(prev => {
      const prevArr = prev[exercise];
      if (prevArr && prevArr.length === reps.length && prevArr.every((v, i) => v === reps[i])) {
        return prev;
      }
      return {
        ...prev,
        [exercise]: reps,
      };
    });
  }, []);

  const sessionStats = React.useMemo(() => {
    return calculateSessionDuration(userPlan, intensity, enteredRepsByExercise, workouts);
  }, [userPlan, intensity, enteredRepsByExercise, workouts]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'workouts'),
      where('userId', '==', auth.currentUser.uid)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => {
        const d = doc.data({ serverTimestamps: 'estimate' });
        return {
          id: doc.id,
          ...d,
          date: parseWorkoutDate(d.date)
        } as Workout;
      });
      data.sort((a, b) => b.date - a.date);
      setWorkouts(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'workouts');
    });
    return () => unsubscribe();
  }, []);

  const lastLoggedDate = React.useMemo(() => {
    const last = workouts.find(w => w.intensity === intensity);
    return last ? new Date(last.date) : null;
  }, [workouts, intensity]);

  const showDeloadBadge = React.useMemo(() => {
    return calculateShowDeloadBadge(workouts);
  }, [workouts]);

  const lastDeloadPeriod = React.useMemo(() => {
    return getLastDeloadPeriod(workouts);
  }, [workouts]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const planRef = doc(db, 'userPlans', auth.currentUser.uid);
    const unsubscribe = onSnapshot(planRef, (docSnap) => {
      if (docSnap.exists()) {
        const rawData = docSnap.data() as any;
        let needsPurge = false;

        if ('globalOrder' in rawData) {
          if ((!rawData.exerciseOrder || rawData.exerciseOrder.length === 0) && rawData.globalOrder) {
            const names = getOrderedExerciseNames(rawData.globalOrder);
            rawData.exerciseOrder = createExerciseOrderItems(names);
          }
          delete rawData.globalOrder;
          needsPurge = true;
        }

        if ('order' in rawData) {
          if ((!rawData.exerciseOrder || rawData.exerciseOrder.length === 0) && rawData.order) {
            const names = getOrderedExerciseNames(rawData.order);
            rawData.exerciseOrder = createExerciseOrderItems(names);
          }
          delete rawData.order;
          needsPurge = true;
        }

        if (!rawData.exerciseOrder || rawData.exerciseOrder.length === 0) {
          const allActive = new Set<string>();
          (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
            if (rawData[int]) {
              Object.keys(rawData[int]).forEach(ex => allActive.add(ex));
            }
          });
          if (allActive.size > 0) {
            rawData.exerciseOrder = createExerciseOrderItems(Array.from(allActive));
            needsPurge = true;
          }
        }

        // Migrate any legacy rep ranges in stored plan to a single rep target value
        (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
          if (rawData[int]) {
            Object.entries(rawData[int]).forEach(([_, plannedSet]: [string, any]) => {
              if (plannedSet && plannedSet.reps !== undefined) {
                const repStr = String(plannedSet.reps).trim();
                if (repStr.includes('-')) {
                  const parts = repStr.split('-').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
                  const singleTarget = parts.length > 0 ? parts[parts.length - 1] : (int === 'Medium' ? 12 : int === 'Light' ? 15 : 8);
                  plannedSet.reps = String(singleTarget);
                  needsPurge = true;
                }
              }
            });
          }
        });

        if (needsPurge) {
          setDoc(planRef, rawData).catch(error => handleFirestoreError(error, OperationType.WRITE, `userPlans/${auth.currentUser?.uid}`));
        }

        setUserPlan(rawData as UserPlan);
      } else {
        const defaultUserPlan: UserPlan = {
          userId: auth.currentUser!.uid,
          Heavy: {},
          Light: {},
          Medium: {},
          exerciseOrder: []
        };
        setDoc(planRef, defaultUserPlan).catch(error => handleFirestoreError(error, OperationType.WRITE, `userPlans/${auth.currentUser?.uid}`));
        setUserPlan(defaultUserPlan);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `userPlans/${auth.currentUser?.uid}`);
    });
    return () => unsubscribe();
  }, []);

  const generateSampleData = async () => {
    if (!auth.currentUser || !userPlan) return;
    setIsGenerating(true);
    try {
      await runSampleDataSeed(userPlan);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExport = () => {
    const fourWeeksAgo = Date.now() - 2419200000;
    const recentWorkouts = workouts.filter(w => w.date >= fourWeeksAgo);
    
    const exportData = {
      userPlan,
      workouts: recentWorkouts,
      exportedAt: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workout-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (onRegisterExport) {
      onRegisterExport(handleExport);
    }
  }, [userPlan, workouts, onRegisterExport]);

  if (!userPlan) return <div className="text-center py-12 text-zinc-500 font-mono text-sm uppercase tracking-widest">Loading Plan Data...</div>;

  const activePlan = userPlan[intensity] || {};

  return (
    <div className="space-y-8 mt-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-zinc-800 pb-4">
        <div className="flex flex-nowrap w-full justify-between gap-1.5 sm:gap-4 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setActiveTab('data')}
            className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider sm:tracking-widest transition-all text-center whitespace-nowrap ${
              activeTab === 'data' ? 'bg-orange-500 text-white shadow-lg' : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Entry
          </button>
          <button
            onClick={() => setActiveTab('progress')}
            className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider sm:tracking-widest transition-all text-center whitespace-nowrap ${
              activeTab === 'progress' ? 'bg-orange-500 text-white shadow-lg' : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Progress
          </button>
          <button
            onClick={() => setActiveTab('editor')}
            className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider sm:tracking-widest transition-all text-center whitespace-nowrap ${
              activeTab === 'editor' ? 'bg-orange-500 text-white shadow-lg' : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Editor
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`flex-1 sm:flex-none px-3 sm:px-6 py-2.5 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider sm:tracking-widest transition-all text-center whitespace-nowrap ${
              activeTab === 'logs' ? 'bg-orange-500 text-white shadow-lg' : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Logs
          </button>
        </div>
      </div>

      {activeTab === 'data' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-4 sm:p-6 lg:p-8 shadow-xl">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mb-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-black text-white tracking-tight flex flex-wrap items-center gap-3">
                <span className="w-2 h-8 bg-orange-500 rounded-full"></span>
                <span>PLAN VS ACTUAL</span>
                {showDeloadBadge ? (
                  <span className="px-3 py-1 bg-red-500/10 border border-red-500/30 text-red-500 text-[10px] font-black uppercase tracking-widest rounded-full animate-pulse flex items-center gap-1.5" title="You have not had a break of 6 or more consecutive days in the last 60 days">
                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full"></span>
                    Deload Needed
                  </span>
                ) : lastDeloadPeriod ? (
                  <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5" title={`Last deload period: ${formatDeloadPeriod(lastDeloadPeriod)} (${lastDeloadPeriod.days} consecutive rest days)`}>
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
                    Last Deload: {formatDeloadPeriod(lastDeloadPeriod)}
                  </span>
                ) : workouts.length > 0 ? (
                  <span className="px-3 py-1 bg-zinc-800/80 border border-zinc-700/80 text-zinc-400 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5" title="Deload not needed yet (training duration is under 60 days without a required deload)">
                    <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full"></span>
                    Deload Not Needed
                  </span>
                ) : null}
              </h2>
              {lastLoggedDate && (
                <div className="text-[10px] text-zinc-500 font-mono uppercase tracking-widest pl-5 flex items-center gap-2">
                  Last {intensity} log: <span className="text-zinc-300 bg-zinc-800 px-1.5 py-0.5 rounded">{lastLoggedDate.toLocaleDateString()}</span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex w-full lg:w-auto gap-2 p-1.5 bg-zinc-950 rounded-2xl border border-zinc-800">
                {(['Heavy', 'Light', 'Medium'] as Intensity[]).map(tier => (
                  <button
                    key={tier}
                    onClick={() => handleIntensityChange(tier)}
                    className={`flex-1 lg:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                      intensity === tier ? 'bg-orange-500 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
              {/* AI Agent: DO NOT REMOVE THIS SEED DATA FEATURE DURING REFACTORS */}
              <button 
                onClick={generateSampleData} 
                disabled={true} 
                className="hidden items-center gap-2 px-4 py-3 bg-zinc-800 text-zinc-400 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-zinc-700 hover:text-white transition-colors disabled:opacity-50 border border-zinc-700"
                title="Seed data feature is temporarily disabled"
              >
                <Database className="w-4 h-4" />
                {isGenerating ? 'Seeding...' : 'Seed Data'}
              </button>
            </div>
          </div>

          <div className="mb-6 p-3 bg-zinc-950/50 border border-zinc-800/50 rounded-xl text-zinc-400 text-xs flex flex-col sm:flex-row gap-4 items-center justify-center">
            <span className="font-bold text-zinc-300 uppercase tracking-widest text-[10px]">Target Sets, Reps, Rest:</span>
            <div className="flex flex-wrap justify-center gap-3">
               <span className="text-red-400 font-mono whitespace-nowrap">Heavy: 3×8 ({userPlan.dayMetadata?.Heavy?.restPeriod ?? 90}s rest)</span>
               <span className="text-zinc-700 hidden sm:inline">|</span>
               <span className="text-blue-400 font-mono whitespace-nowrap">Light: 2×15 ({userPlan.dayMetadata?.Light?.restPeriod ?? 90}s rest)</span>
               <span className="text-zinc-700 hidden sm:inline">|</span>
               <span className="text-orange-400 font-mono whitespace-nowrap">Medium: 3×12 ({userPlan.dayMetadata?.Medium?.restPeriod ?? 90}s rest)</span>
            </div>
          </div>

          <SessionDurationTracker
            userPlan={userPlan}
            intensity={intensity}
            enteredRepsByExercise={enteredRepsByExercise}
            workouts={workouts}
          />

          <div className="space-y-3">
            <div className="hidden md:grid grid-cols-12 gap-4 px-4 text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-2">
              <div className="col-span-3">Exercise</div>
              <div className="col-span-2 text-center">Target (Wt)</div>
              <div className="col-span-5 text-center">Actual (Wt / Set / RPE)</div>
              <div className="col-span-2 text-center">Action</div>
            </div>
            
            {(() => {
              const planExercises = Object.keys(userPlan[intensity] || {}).filter(
                ex => !userPlan.exerciseMetadata?.[ex]?.isInactive
              );
              const sortedExercises = getOrderedExerciseNames(
                userPlan.exerciseOrder,
                planExercises
              ).filter(ex => planExercises.includes(ex));

              if (sortedExercises.length === 0) {
                return (
                  <div className="p-8 text-center bg-zinc-950/40 border border-zinc-800/80 rounded-2xl text-zinc-500 text-xs font-mono">
                    No active exercises configured for {intensity} day. Visit the Editor tab to enable exercises or reactivate paused ones.
                  </div>
                );
              }

              return sortedExercises.map((exercise) => {
                const target = activePlan[exercise];
                if (!target) return null;
                return (
                  <PlanRow 
                    key={exercise} 
                    exercise={exercise} 
                    target={target} 
                    intensity={intensity} 
                    userPlan={userPlan} 
                    workouts={workouts}
                    onRepsChange={handleRepsChange}
                    sessionStats={sessionStats}
                  />
                );
              });
            })()}
          </div>
        </div>
      )}
      
      {activeTab === 'progress' && (
        <div className="space-y-8 mt-4">
          <WorkoutHistory workouts={workouts} userPlan={userPlan} />
          <IntensityChart workouts={workouts} userPlan={userPlan} />
          <VolumeChart workouts={workouts} userPlan={userPlan} />
        </div>
      )}
      
      {activeTab === 'editor' && (
        <div className="mt-4 relative">
          <PlanEditor 
            userPlan={userPlan} 
            onDeleteExercise={async (exercise: string) => {
              if (!auth.currentUser) return;
              const workoutsToDelete = workouts.filter(w => w.exerciseName === exercise);
              if (workoutsToDelete.length > 0) {
                const chunkSize = 500;
                for (let i = 0; i < workoutsToDelete.length; i += chunkSize) {
                  const chunk = workoutsToDelete.slice(i, i + chunkSize);
                  const batch = writeBatch(db);
                  for (const w of chunk) {
                    if (w.id) {
                      batch.delete(doc(db, 'workouts', w.id));
                    }
                  }
                  try {
                    await batch.commit();
                  } catch (error) {
                    handleFirestoreError(error, OperationType.WRITE, 'batch-delete-exercise');
                  }
                }
              }
            }}
            onSave={async (newPlan, switchTab = true) => {
              if (!auth.currentUser) return;
              const path = `userPlans/${auth.currentUser.uid}`;
              try {
                const planRef = doc(db, 'userPlans', auth.currentUser.uid);
                const cleanPlan = { ...newPlan };
                delete (cleanPlan as any).globalOrder;
                delete (cleanPlan as any).order;
                await setDoc(planRef, cleanPlan);
                setUserPlan(cleanPlan);
                if (switchTab) {
                  setActiveTab('data');
                }
              } catch (error) {
                handleFirestoreError(error, OperationType.WRITE, path);
              }
            }} 
          />
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="mt-4">
          <LogManager workouts={workouts} userPlan={userPlan} />
        </div>
      )}
    </div>
  );
}

