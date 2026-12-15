import React, { useState, useEffect } from 'react';
import { UserPlan, Intensity, PlannedSet, SetStyle, MUSCLE_GROUPS, ExerciseEquipment, EXERCISE_EQUIPMENT_OPTIONS } from '../types';
import {
  getOrderedExerciseNames,
  createExerciseOrderItems,
  normalizeVideoUrl,
  calculateEffectiveWeight,
  DEFAULT_REST_PAUSE_SECONDS,
  MIN_REST_PAUSE_SECONDS,
  MAX_REST_PAUSE_SECONDS,
  getRestPausePeriod,
} from '../lib/workoutUtils';
import { Plus, Trash2, ArrowUp, ArrowDown, Download, MessageSquare, AlertCircle, Save, X, Video, ExternalLink, Archive, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { generatePlanPDF } from './planEditor/planPdfExport';
import { DeleteExerciseModal } from './planEditor/DeleteExerciseModal';
import { WeeklyVolumeSummary } from './planEditor/WeeklyVolumeSummary';
import { InactiveExercisesSection } from './planEditor/InactiveExercisesSection';

interface PlanEditorProps {
  userPlan: UserPlan;
  onSave: (newPlan: UserPlan, switchTab?: boolean) => Promise<void>;
  onDeleteExercise?: (exercise: string) => Promise<void>;
}

export const PlanEditor: React.FC<PlanEditorProps> = ({ userPlan, onSave, onDeleteExercise }) => {
  const [editedPlan, setEditedPlan] = useState<UserPlan>(userPlan);
  const [newExercise, setNewExercise] = useState('');
  const [error, setError] = useState('');
  const [exerciseToDelete, setExerciseToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [exercises, setExercises] = useState<string[]>(() => {
    const allActive = new Set<string>();
    (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
      Object.keys(userPlan[int] || {}).forEach(ex => allActive.add(ex));
    });
    Object.keys(userPlan.exerciseMetadata || {}).forEach(ex => allActive.add(ex));
    return getOrderedExerciseNames(
      userPlan.exerciseOrder,
      Array.from(allActive)
    );
  });

  useEffect(() => {
    setEditedPlan(userPlan);
    const allActive = new Set<string>();
    (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
      Object.keys(userPlan[int] || {}).forEach(ex => allActive.add(ex));
    });
    Object.keys(userPlan.exerciseMetadata || {}).forEach(ex => allActive.add(ex));
    setExercises(
      getOrderedExerciseNames(
        userPlan.exerciseOrder,
        Array.from(allActive)
      )
    );
  }, [userPlan]);

  const toggleExercise = (exercise: string, intensity: Intensity) => {
    const newPlan = { ...editedPlan };
    const dayPlan = { ...newPlan[intensity] };
    
    if (dayPlan[exercise]) {
      delete dayPlan[exercise];
    } else {
      const defaultSets = intensity === 'Light' ? 2 : 3;
      const defaultReps = intensity === 'Medium' ? '12' : (intensity === 'Light' ? '15' : '8');
      const existingData = 
        newPlan[intensity]?.[exercise] ||
        newPlan.Heavy[exercise] || 
        newPlan.Light[exercise] || 
        newPlan.Medium[exercise];
      
      const parsedExistingReps = existingData?.reps ? parseInt(String(existingData.reps).trim(), 10) : NaN;
        
      dayPlan[exercise] = { 
        weight: existingData?.weight ?? 50, 
        sets: existingData?.sets ?? defaultSets, 
        reps: !isNaN(parsedExistingReps) && parsedExistingReps > 0 ? String(parsedExistingReps) : defaultReps,
        isBW: existingData?.isBW ?? false
      };
    }
    
    newPlan[intensity] = dayPlan;
    setEditedPlan(newPlan);
  };

  const updateTarget = (exercise: string, intensity: Intensity, field: keyof PlannedSet, value: string | number | boolean) => {
    setEditedPlan(prev => ({
      ...prev,
      [intensity]: {
        ...prev[intensity],
        [exercise]: {
          ...prev[intensity][exercise],
          [field]: field === 'isBW'
            ? Boolean(value)
            : field === 'setStyle'
              ? (value as SetStyle)
              : field === 'reps'
                ? (value === '' ? '' : String(parseInt(String(value).trim(), 10) || ''))
                : Number(value)
        }
      }
    }));
  };

  const setLightSetStyle = (exercise: string, style: SetStyle) => {
    setEditedPlan(prev => {
      const existing = prev.Light[exercise];
      if (!existing) return prev;
      const nextSets = style === 'rest-pause' ? 3 : (existing.sets === 3 ? 2 : existing.sets);
      return {
        ...prev,
        Light: {
          ...prev.Light,
          [exercise]: {
            ...existing,
            setStyle: style,
            sets: nextSets,
            reps: existing.reps || '15',
          }
        }
      };
    });
  };

  const updateDayMetadata = (intensity: Intensity, field: 'restPeriod' | 'restPausePeriod', value: string) => {
    setEditedPlan(prev => ({
      ...prev,
      dayMetadata: {
        ...prev.dayMetadata,
        [intensity]: {
          ...(prev.dayMetadata?.[intensity] || {}),
          [field]: Number(value)
        }
      }
    }));
  };

  const updateMetadata = (exercise: string, field: 'muscleGroup' | 'pushPull' | 'notes' | 'additionalRest' | 'videoUrl' | 'equipment' | 'isInactive', value: string | number | boolean | undefined) => {
    setEditedPlan(prev => ({
      ...prev,
      exerciseMetadata: {
        ...(prev.exerciseMetadata || {}),
        [exercise]: {
          ...(prev.exerciseMetadata?.[exercise] || {}),
          [field]: value
        }
      }
    }));
  };

  const activeExercises = exercises.filter(ex => !editedPlan.exerciseMetadata?.[ex]?.isInactive);
  const inactiveExercises = exercises.filter(ex => !!editedPlan.exerciseMetadata?.[ex]?.isInactive);

  const toggleInactive = async (exercise: string, makeInactive: boolean, autoPersist = false) => {
    const newPlan = {
      ...editedPlan,
      exerciseMetadata: {
        ...(editedPlan.exerciseMetadata || {}),
        [exercise]: {
          ...(editedPlan.exerciseMetadata?.[exercise] || {}),
          isInactive: makeInactive
        }
      }
    };
    setEditedPlan(newPlan);
    if (autoPersist && onSave) {
      await onSave(newPlan, false);
    }
  };

  const promptRemoveExercise = (exercise: string) => {
    setExerciseToDelete(exercise);
  };

  const confirmDeleteExercise = async (exercise: string) => {
    setIsDeleting(true);
    try {
      if (onDeleteExercise) {
        await onDeleteExercise(exercise);
      }

      const newPlan = { ...editedPlan };
      (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
         const dayPlan = { ...newPlan[int] };
         delete dayPlan[exercise];
         newPlan[int] = dayPlan;
      });
      
      // Also remove from order structures and metadata
      const remainingExercises = exercises.filter(e => e !== exercise);
      const updatedOrder = createExerciseOrderItems(remainingExercises);
      newPlan.exerciseOrder = updatedOrder;

      if (newPlan.exerciseMetadata) {
        const newMeta = { ...newPlan.exerciseMetadata };
        delete newMeta[exercise];
        newPlan.exerciseMetadata = newMeta;
      }

      setEditedPlan(newPlan);
      setExercises(remainingExercises);

      if (onSave) {
        await onSave(newPlan, false);
      }
      setExerciseToDelete(null);
    } catch (err) {
      console.error('Failed to delete exercise:', err);
      setError('Failed to delete exercise. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const moveExercise = (index: number, direction: -1 | 1) => {
    if (index + direction < 0 || index + direction >= exercises.length) return;
    const newExercises = [...exercises];
    const temp = newExercises[index];
    newExercises[index] = newExercises[index + direction];
    newExercises[index + direction] = temp;
    setExercises(newExercises);
  };

  const moveActiveExercise = (exercise: string, direction: -1 | 1) => {
    const activeList = exercises.filter(ex => !editedPlan.exerciseMetadata?.[ex]?.isInactive);
    const currentActiveIndex = activeList.indexOf(exercise);
    if (currentActiveIndex === -1) return;
    const targetActiveIndex = currentActiveIndex + direction;
    if (targetActiveIndex < 0 || targetActiveIndex >= activeList.length) return;

    const targetExercise = activeList[targetActiveIndex];
    const idx1 = exercises.indexOf(exercise);
    const idx2 = exercises.indexOf(targetExercise);
    if (idx1 === -1 || idx2 === -1) return;

    const newExercises = [...exercises];
    newExercises[idx1] = targetExercise;
    newExercises[idx2] = exercise;
    setExercises(newExercises);
  };

  const handleAddExercise = () => {
    const normalized = newExercise.trim();
    if (!normalized) return;
    
    if (exercises.includes(normalized)) {
      if (editedPlan.exerciseMetadata?.[normalized]?.isInactive) {
        toggleInactive(normalized, false);
        setNewExercise('');
        setError('');
        return;
      }
      setError('Exercise already exists in your plan');
      return;
    }
    
    setExercises([...exercises, normalized]);
    setNewExercise('');
    setError('');
  };

  const handleSave = () => {
    const finalPlan = { ...editedPlan };
    const orderItems = createExerciseOrderItems(exercises);
    finalPlan.exerciseOrder = orderItems;
    delete (finalPlan as any).globalOrder;
    delete (finalPlan as any).order;
    
    // Ensure dayMetadata is populated with defaults before saving
    if (!finalPlan.dayMetadata) {
      finalPlan.dayMetadata = {};
    }
    (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
      if (!finalPlan.dayMetadata![int]) {
        finalPlan.dayMetadata![int] = {};
      }
      if (finalPlan.dayMetadata![int]!.restPeriod === undefined) {
        finalPlan.dayMetadata![int]!.restPeriod = 90;
      }
    });
    finalPlan.dayMetadata.Light = {
      ...finalPlan.dayMetadata.Light,
      restPausePeriod: getRestPausePeriod(finalPlan),
    };

    // Ensure all planned sets have single rep targets and consistent RP sets count
    (['Heavy', 'Light', 'Medium'] as Intensity[]).forEach(int => {
      if (finalPlan[int]) {
        Object.entries(finalPlan[int]).forEach(([_, target]: [string, PlannedSet]) => {
          if (target && target.reps !== undefined) {
            const parsed = parseInt(String(target.reps).trim(), 10);
            target.reps = String(isNaN(parsed) || parsed <= 0 ? (int === 'Medium' ? 12 : int === 'Light' ? 15 : 8) : parsed);
          }
          if (int === 'Light' && target?.setStyle === 'rest-pause') {
            target.sets = 3;
          }
        });
      }
    });

    onSave(finalPlan);
  };

  const generatePDF = () => {
    generatePlanPDF(editedPlan, activeExercises);
  };


  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 sm:p-6 lg:p-8 shadow-xl max-w-[1200px] mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-6">
        <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-3">
          <span className="w-2 h-8 bg-blue-500 rounded-full"></span>
          PLAN EDITOR
        </h2>
        <div className="flex flex-wrap gap-3 w-full sm:w-auto">
          <button 
            onClick={generatePDF}
            className="flex-1 sm:flex-none px-4 py-2.5 bg-zinc-900 border border-zinc-800 text-white text-sm font-black uppercase tracking-widest rounded-xl hover:bg-zinc-800 transition-colors active:scale-95 flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            PDF
          </button>
          <button 
            onClick={handleSave}
            className="w-full sm:w-auto px-6 py-2.5 bg-white text-black text-sm font-black uppercase tracking-widest rounded-xl hover:bg-blue-500 hover:text-white transition-colors active:scale-95"
          >
            Save Plan
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-xl text-sm mb-6">
          {error}
        </div>
      )}

      <div className="border border-zinc-800 rounded-2xl overflow-hidden bg-zinc-900/30">
        {/* Mobile View */}
        <div className="md:hidden divide-y divide-zinc-800">
          {activeExercises.length === 0 && (
            <div className="p-8 text-center text-zinc-500 font-mono text-xs uppercase tracking-widest">
              No active exercises in plan.
            </div>
          )}
          {activeExercises.map((exercise, idx) => (
            <div key={exercise} className="p-4 space-y-4">
              <div className="flex justify-between items-start gap-4">
                <div className="flex-1 space-y-3">
                  <div className="text-sm font-black text-white uppercase tracking-wider">{exercise}</div>
                  <div className="flex gap-2">
                    <select
                      value={editedPlan.exerciseMetadata?.[exercise]?.muscleGroup || ''}
                      onChange={(e) => updateMetadata(exercise, 'muscleGroup', e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 text-xs text-zinc-400 focus:outline-none focus:border-blue-500 flex-1"
                    >
                      <option value="">Muscle Group...</option>
                      {MUSCLE_GROUPS.map((mg) => (
                        <option key={mg} value={mg}>{mg}</option>
                      ))}
                    </select>
                    <select
                      value={editedPlan.exerciseMetadata?.[exercise]?.pushPull || ''}
                      onChange={(e) => updateMetadata(exercise, 'pushPull', e.target.value)}
                      className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 text-xs text-zinc-400 focus:outline-none focus:border-blue-500 flex-1"
                    >
                      <option value="">Push/Pull...</option>
                      <option value="Push">Push</option>
                      <option value="Pull">Pull</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={editedPlan.exerciseMetadata?.[exercise]?.equipment || ''}
                      onChange={(e) => updateMetadata(exercise, 'equipment', (e.target.value as ExerciseEquipment) || undefined)}
                      className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 text-xs text-zinc-400 focus:outline-none focus:border-blue-500 flex-1"
                    >
                      <option value="">Equipment...</option>
                      {EXERCISE_EQUIPMENT_OPTIONS.map((eq) => (
                        <option key={eq} value={eq}>{eq}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2 items-center text-xs text-zinc-400 mt-1">
                    <label>+ Rest (s):</label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      placeholder="0"
                      value={editedPlan.exerciseMetadata?.[exercise]?.additionalRest ?? ''}
                      onChange={(e) => updateMetadata(exercise, 'additionalRest', e.target.value ? Number(e.target.value) : undefined)}
                      className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 w-20 text-center focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex gap-1">
                    <button 
                      onClick={() => moveActiveExercise(exercise, -1)} 
                      disabled={idx === 0}
                      className="p-2 text-zinc-500 hover:text-white disabled:opacity-30 bg-zinc-900 border border-zinc-800 rounded-lg transition-colors"
                      title="Move Up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => moveActiveExercise(exercise, 1)} 
                      disabled={idx === activeExercises.length - 1}
                      className="p-2 text-zinc-500 hover:text-white disabled:opacity-30 bg-zinc-900 border border-zinc-800 rounded-lg transition-colors"
                      title="Move Down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex gap-1">
                    <button 
                      onClick={() => toggleInactive(exercise, true, true)}
                      className="p-2 text-zinc-500 hover:text-amber-400 bg-zinc-900 border border-zinc-800 rounded-lg transition-colors"
                      title="Deactivate (Keep Logs)"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => promptRemoveExercise(exercise)}
                      className="p-2 text-zinc-500 hover:text-red-500 bg-zinc-900 border border-zinc-800 rounded-lg transition-colors"
                      title="Delete or Deactivate"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-1 gap-2">
                {(['Heavy', 'Light', 'Medium'] as Intensity[]).map(intensity => {
                  const isActive = !!editedPlan[intensity][exercise];
                  const target = editedPlan[intensity][exercise];
                  const isRP = intensity === 'Light' && target?.setStyle === 'rest-pause';
                  return (
                    <div key={intensity} className="bg-zinc-950/50 border border-zinc-800 rounded-xl p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer text-[10px] font-black text-zinc-400 uppercase tracking-widest">
                          <input 
                            type="checkbox" 
                            checked={isActive} 
                            onChange={() => toggleExercise(exercise, intensity)}
                            className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-blue-500"
                          />
                          {intensity} Day
                        </label>
                        {!isActive && <span className="text-[10px] text-zinc-600 font-black uppercase tracking-widest">Disabled</span>}
                        {isActive && intensity === 'Light' && target && (
                          <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-[10px] font-black tracking-wider">
                            <button
                              type="button"
                              onClick={() => setLightSetStyle(exercise, 'straight')}
                              className={`px-2 py-0.5 rounded transition-colors ${
                                !isRP ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'
                              }`}
                            >
                              ST
                            </button>
                            <button
                              type="button"
                              onClick={() => setLightSetStyle(exercise, 'rest-pause')}
                              className={`px-2 py-0.5 rounded transition-colors ${
                                isRP ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-zinc-500 hover:text-cyan-400'
                              }`}
                            >
                              RP
                            </button>
                          </div>
                        )}
                      </div>
                      
                      {isActive && target && (
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap justify-between items-center gap-2">
                            <div className={`flex gap-1 items-center bg-zinc-900 border rounded-lg p-1 ${isRP ? 'border-cyan-500/40' : 'border-zinc-800'}`}>
                              {isRP ? (
                                <span
                                  className="px-1.5 py-0.5 text-[10px] font-black font-mono text-cyan-300 bg-cyan-500/15 rounded"
                                  title="Doggcrapp Rest-Pause (3 mini-sets)"
                                >
                                  RP
                                </span>
                              ) : (
                                <>
                                  <input 
                                    type="number" 
                                    value={target.sets} 
                                    onChange={e => updateTarget(exercise, intensity, 'sets', e.target.value)}
                                    className="w-8 bg-transparent text-center text-xs font-mono text-white focus:outline-none"
                                    title="Sets"
                                  />
                                  <span className="text-zinc-600 font-mono text-[10px]">x</span>
                                </>
                              )}
                              <input 
                                type="number" 
                                min="1"
                                step="1"
                                value={target.reps} 
                                onChange={e => updateTarget(exercise, intensity, 'reps', e.target.value)}
                                className="w-10 bg-transparent text-center text-xs font-mono text-white focus:outline-none"
                                title={isRP ? 'Total Target Reps (3 mini-sets)' : 'Reps'}
                              />
                              <span className="text-zinc-600 font-mono text-[10px]">@</span>
                              {target.isBW ? (
                                <span className="w-12 text-center text-xs font-mono font-bold text-orange-400">BW</span>
                              ) : (
                                <input 
                                  type="number" 
                                  value={target.weight} 
                                  onChange={e => updateTarget(exercise, intensity, 'weight', e.target.value)}
                                  className="w-12 bg-transparent text-center text-xs font-mono text-white focus:outline-none"
                                  title="Weight"
                                />
                              )}
                            </div>

                            <label className="flex items-center gap-1 cursor-pointer text-[10px] font-bold bg-zinc-900 border border-zinc-800 rounded px-2 py-1 select-none">
                              <input 
                                type="checkbox" 
                                checked={!!target.isBW} 
                                onChange={e => updateTarget(exercise, intensity, 'isBW', e.target.checked)}
                                className="w-3.5 h-3.5 rounded border-zinc-700 bg-zinc-800 text-orange-500 focus:ring-orange-500 focus:ring-offset-zinc-900"
                              />
                              <span className={target.isBW ? "text-orange-400 font-black" : "text-zinc-500"}>BW</span>
                            </label>

                            <div className="flex items-center gap-1.5">
                              <div className="flex items-center gap-1 text-[10px] bg-zinc-900 border border-zinc-800 rounded px-2 py-1">
                                <span className="text-zinc-600">Rest:</span>
                                <input 
                                  type="number" 
                                  value={editedPlan.dayMetadata?.[intensity]?.restPeriod ?? 90}
                                  onChange={(e) => updateDayMetadata(intensity, 'restPeriod', e.target.value)}
                                  className="w-8 bg-transparent text-white text-center focus:outline-none"
                                />
                                <span className="text-zinc-600">s</span>
                              </div>
                              {intensity === 'Light' && (
                                <div className="flex items-center gap-1 text-[10px] bg-cyan-500/10 border border-cyan-500/30 rounded px-2 py-1" title="Rest-Pause intra-set timer (15-30s)">
                                  <span className="text-cyan-400 font-bold">RP:</span>
                                  <input 
                                    type="number"
                                    min={MIN_REST_PAUSE_SECONDS}
                                    max={MAX_REST_PAUSE_SECONDS}
                                    value={editedPlan.dayMetadata?.Light?.restPausePeriod ?? DEFAULT_REST_PAUSE_SECONDS}
                                    onChange={(e) => updateDayMetadata('Light', 'restPausePeriod', e.target.value)}
                                    onBlur={() => updateDayMetadata('Light', 'restPausePeriod', String(getRestPausePeriod(editedPlan)))}
                                    className="w-7 bg-transparent text-cyan-200 text-center focus:outline-none font-mono"
                                  />
                                  <span className="text-cyan-500/80">s</span>
                                </div>
                              )}
                            </div>
                          </div>
                          {isRP && (
                            <div className="text-[10px] font-mono text-cyan-400/80">
                              DC Rest-Pause: 3 mini-sets · {target.reps || '15'} total rep target
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                <Video className="w-4 h-4 text-red-500 flex-shrink-0" />
                <input
                  type="url"
                  value={editedPlan.exerciseMetadata?.[exercise]?.videoUrl || ''}
                  onChange={(e) => updateMetadata(exercise, 'videoUrl', e.target.value)}
                  placeholder="YouTube Video Link (e.g. https://youtu.be/...)"
                  className="bg-transparent text-xs text-zinc-300 placeholder:text-zinc-600 focus:outline-none w-full"
                />
                {editedPlan.exerciseMetadata?.[exercise]?.videoUrl && (
                  <a
                    href={normalizeVideoUrl(editedPlan.exerciseMetadata[exercise].videoUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-zinc-500 hover:text-red-400 p-1 transition-colors flex-shrink-0"
                    title="Preview video link in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <textarea
                value={editedPlan.exerciseMetadata?.[exercise]?.notes || ''}
                onChange={(e) => updateMetadata(exercise, 'notes', e.target.value)}
                placeholder="Exercise Notes & Performance Cues..."
                className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-300 placeholder:text-zinc-700 focus:outline-none focus:border-blue-500 w-full min-h-[80px] resize-none"
              />
            </div>
          ))}
        </div>

        {/* Desktop View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-zinc-900 border-b border-zinc-800 text-xs font-black uppercase tracking-widest text-zinc-500">
                <th className="p-4 w-1/4">Exercise</th>
                {(['Heavy', 'Light', 'Medium'] as Intensity[]).map(intensity => (
                  <th key={intensity} className="p-4 w-1/5">
                    <div className="flex flex-col gap-2">
                      <span>{intensity} Day</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex items-center gap-1 text-[10px] bg-zinc-950 border border-zinc-800 rounded px-2 py-1 w-max">
                          <span className="text-zinc-600">Rest:</span>
                          <input 
                            type="number" 
                            value={editedPlan.dayMetadata?.[intensity]?.restPeriod ?? 90}
                            onChange={(e) => updateDayMetadata(intensity, 'restPeriod', e.target.value)}
                            className="w-10 bg-transparent text-white border-none p-0 text-center focus:outline-none"
                          />
                          <span className="text-zinc-600">sec</span>
                        </div>
                        {intensity === 'Light' && (
                          <div
                            className="flex items-center gap-1 text-[10px] bg-cyan-500/10 border border-cyan-500/30 rounded px-2 py-1 w-max"
                            title="Doggcrapp intra-set Rest-Pause timer (15-30s)"
                          >
                            <span className="text-cyan-400 font-black">RP:</span>
                            <input
                              type="number"
                              min={MIN_REST_PAUSE_SECONDS}
                              max={MAX_REST_PAUSE_SECONDS}
                              value={editedPlan.dayMetadata?.Light?.restPausePeriod ?? DEFAULT_REST_PAUSE_SECONDS}
                              onChange={(e) => updateDayMetadata('Light', 'restPausePeriod', e.target.value)}
                              onBlur={() => updateDayMetadata('Light', 'restPausePeriod', String(getRestPausePeriod(editedPlan)))}
                              className="w-8 bg-transparent text-cyan-200 border-none p-0 text-center focus:outline-none font-mono"
                            />
                            <span className="text-cyan-500/80">s</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </th>
                ))}
                <th className="p-4 w-[120px] text-right align-top">Actions</th>
              </tr>
            </thead>
            <tbody>
              {activeExercises.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-zinc-500 font-mono text-xs uppercase tracking-widest">
                    No active exercises in plan.
                  </td>
                </tr>
              )}
              {activeExercises.map((exercise, idx) => (
                <React.Fragment key={exercise}>
                  <tr className="hover:bg-zinc-900/30 transition-colors">
                    <td className="p-4 font-bold text-white text-sm align-top">
                      <div className="mb-3">{exercise}</div>
                      <div className="flex flex-col gap-2 max-w-[150px]">
                        <select
                          value={editedPlan.exerciseMetadata?.[exercise]?.muscleGroup || ''}
                          onChange={(e) => updateMetadata(exercise, 'muscleGroup', e.target.value)}
                          className="bg-zinc-950 border border-zinc-800 rounded-lg p-1.5 text-xs text-zinc-400 focus:outline-none focus:border-blue-500 w-full"
                        >
                          <option value="">Muscle Group...</option>
                          {MUSCLE_GROUPS.map((mg) => (
                            <option key={mg} value={mg}>{mg}</option>
                          ))}
                        </select>
                        <select
                          value={editedPlan.exerciseMetadata?.[exercise]?.pushPull || ''}
                          onChange={(e) => updateMetadata(exercise, 'pushPull', e.target.value)}
                          className="bg-zinc-950 border border-zinc-800 rounded-lg p-1.5 text-xs text-zinc-400 focus:outline-none focus:border-blue-500 w-full"
                        >
                          <option value="">Push/Pull...</option>
                          <option value="Push">Push</option>
                          <option value="Pull">Pull</option>
                        </select>
                        <select
                          value={editedPlan.exerciseMetadata?.[exercise]?.equipment || ''}
                          onChange={(e) => updateMetadata(exercise, 'equipment', (e.target.value as ExerciseEquipment) || undefined)}
                          className="bg-zinc-950 border border-zinc-800 rounded-lg p-1.5 text-xs text-zinc-400 focus:outline-none focus:border-blue-500 w-full"
                        >
                          <option value="">Equipment...</option>
                          {EXERCISE_EQUIPMENT_OPTIONS.map((eq) => (
                            <option key={eq} value={eq}>{eq}</option>
                          ))}
                        </select>
                        <div className="flex items-center justify-between text-xs text-zinc-400 mt-1">
                          <span>+ Rest (s)</span>
                          <input
                            type="number"
                            min="0"
                            step="5"
                            placeholder="0"
                            value={editedPlan.exerciseMetadata?.[exercise]?.additionalRest ?? ''}
                            onChange={(e) => updateMetadata(exercise, 'additionalRest', e.target.value ? Number(e.target.value) : undefined)}
                            className="bg-zinc-950 border border-zinc-800 rounded-lg p-1 w-14 text-center focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </td>
                    {(['Heavy', 'Light', 'Medium'] as Intensity[]).map(intensity => {
                      const isActive = !!editedPlan[intensity][exercise];
                      const target = editedPlan[intensity][exercise];
                      const isRP = intensity === 'Light' && target?.setStyle === 'rest-pause';
                      
                      return (
                        <td key={intensity} className="p-4 align-top">
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-zinc-400 hover:text-zinc-200 transition-colors w-fit">
                              <input 
                                type="checkbox" 
                                checked={isActive} 
                                onChange={() => toggleExercise(exercise, intensity)}
                                className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-blue-500 focus:ring-blue-500 focus:ring-offset-zinc-900"
                              />
                              {isActive ? 'ENABLED' : 'DISABLED'}
                            </label>
                            {intensity === 'Light' && isActive && target && (
                              <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[10px] font-black tracking-wider">
                                <button
                                  type="button"
                                  onClick={() => setLightSetStyle(exercise, 'straight')}
                                  className={`px-1.5 py-0.5 rounded transition-colors ${
                                    !isRP ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'
                                  }`}
                                  title="Straight Sets"
                                >
                                  ST
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLightSetStyle(exercise, 'rest-pause')}
                                  className={`px-1.5 py-0.5 rounded transition-colors ${
                                    isRP ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-zinc-500 hover:text-cyan-400'
                                  }`}
                                  title="Doggcrapp Rest-Pause (3 mini-sets, total rep target)"
                                >
                                  RP
                                </button>
                              </div>
                            )}
                          </div>
                          
                          {isActive && target && (
                            <div className="flex flex-col gap-1.5">
                              <div className={`flex gap-1.5 items-center bg-zinc-950 border rounded-lg p-1.5 w-max ${isRP ? 'border-cyan-500/40' : 'border-zinc-800'}`}>
                                {isRP ? (
                                  <span
                                    className="px-2 py-1 text-xs font-black font-mono text-cyan-300 bg-cyan-500/15 rounded"
                                    title="Doggcrapp Rest-Pause (3 mini-sets)"
                                  >
                                    RP
                                  </span>
                                ) : (
                                  <>
                                    <input 
                                      type="number" 
                                      title="Sets"
                                      value={target.sets} 
                                      onChange={e => updateTarget(exercise, intensity, 'sets', e.target.value)}
                                      className="w-10 bg-transparent border-none p-1 text-center text-sm font-mono text-white focus:outline-none focus:bg-zinc-800 rounded"
                                    />
                                    <span className="text-zinc-600 font-mono text-xs">x</span>
                                  </>
                                )}
                                <input 
                                  type="number" 
                                  min="1"
                                  step="1"
                                  title={isRP ? 'Total Target Reps (across 3 mini-sets)' : 'Reps'}
                                  value={target.reps} 
                                  onChange={e => updateTarget(exercise, intensity, 'reps', e.target.value)}
                                  className="w-12 bg-transparent border-none p-1 text-center text-sm font-mono text-white focus:outline-none focus:bg-zinc-800 rounded"
                                />
                                <span className="text-zinc-600 font-mono text-xs">@</span>
                                {target.isBW ? (
                                  <span className="w-14 text-center text-sm font-mono font-bold text-orange-400 py-1">BW</span>
                                ) : (
                                  <input 
                                    type="number" 
                                    title="Weight"
                                    value={target.weight} 
                                    onChange={e => updateTarget(exercise, intensity, 'weight', e.target.value)}
                                    className="w-14 bg-transparent border-none p-1 text-center text-sm font-mono text-white focus:outline-none focus:bg-zinc-800 rounded"
                                  />
                                )}
                              </div>
                              {isRP && (
                                <span className="text-[10px] font-mono text-cyan-400/80">
                                  3 mini-sets · tot reps
                                </span>
                              )}
                              <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-zinc-400 hover:text-zinc-200 select-none w-fit">
                                <input 
                                  type="checkbox" 
                                  checked={!!target.isBW} 
                                  onChange={e => updateTarget(exercise, intensity, 'isBW', e.target.checked)}
                                  className="w-3.5 h-3.5 rounded border-zinc-700 bg-zinc-800 text-orange-500 focus:ring-orange-500 focus:ring-offset-zinc-900"
                                />
                                <span className={target.isBW ? "text-orange-400 font-black" : "text-zinc-500"}>Bodyweight (BW)</span>
                              </label>
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="p-4 align-middle">
                      <div className="flex items-center justify-end gap-1">
                        <button 
                          onClick={() => moveActiveExercise(exercise, -1)} 
                          disabled={idx === 0}
                          className="p-1.5 text-zinc-500 hover:text-white disabled:opacity-30 disabled:hover:text-zinc-500 rounded-md hover:bg-zinc-800 transition-colors"
                          title="Move Up"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => moveActiveExercise(exercise, 1)} 
                          disabled={idx === activeExercises.length - 1}
                          className="p-1.5 text-zinc-500 hover:text-white disabled:opacity-30 disabled:hover:text-zinc-500 rounded-md hover:bg-zinc-800 transition-colors"
                          title="Move Down"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => toggleInactive(exercise, true, true)}
                          className="p-1.5 text-zinc-500 hover:text-amber-400 rounded-md hover:bg-amber-500/10 transition-colors"
                          title="Deactivate (Keep Logs)"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => promptRemoveExercise(exercise)}
                          className="p-1.5 text-zinc-500 hover:text-red-500 rounded-md hover:bg-red-500/10 transition-colors"
                          title="Delete or Deactivate"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr className="border-b border-zinc-800/50 bg-zinc-900/5 hover:bg-zinc-900/20 transition-colors">
                    <td colSpan={5} className="p-4 pt-0">
                      <div className="flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between">
                        <div className="flex gap-2 items-center flex-1 w-full">
                          <div className="text-zinc-600 flex-shrink-0">
                            <MessageSquare className="w-3.5 h-3.5" />
                          </div>
                          <textarea
                            value={editedPlan.exerciseMetadata?.[exercise]?.notes || ''}
                            onChange={(e) => updateMetadata(exercise, 'notes', e.target.value)}
                            placeholder="Add cues, machine settings, or performance notes for this exercise..."
                            className="bg-transparent border-none p-0 text-xs text-zinc-400 placeholder:text-zinc-700 focus:outline-none focus:ring-0 w-full min-h-[36px] resize-none"
                            rows={1}
                          />
                        </div>
                        <div className="flex items-center gap-2 bg-zinc-950/80 border border-zinc-800 rounded-lg px-2.5 py-1.5 w-full lg:w-96 flex-shrink-0">
                          <Video className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                          <input
                            type="url"
                            value={editedPlan.exerciseMetadata?.[exercise]?.videoUrl || ''}
                            onChange={(e) => updateMetadata(exercise, 'videoUrl', e.target.value)}
                            placeholder="YouTube link (e.g. https://youtu.be/...)"
                            className="bg-transparent text-xs text-zinc-300 placeholder:text-zinc-600 focus:outline-none w-full"
                          />
                          {editedPlan.exerciseMetadata?.[exercise]?.videoUrl && (
                            <a
                              href={normalizeVideoUrl(editedPlan.exerciseMetadata[exercise].videoUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-zinc-500 hover:text-red-400 transition-colors p-0.5 flex-shrink-0"
                              title="Preview YouTube video in new tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        
        <div className="p-4 border-t border-zinc-800 bg-zinc-900/50 flex gap-3">
          <input 
            type="text" 
            value={newExercise}
            onChange={(e) => setNewExercise(e.target.value)}
            placeholder="Add new exercise..."
            className="flex-1 bg-zinc-950 border border-zinc-800 text-white px-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 text-sm font-bold"
            onKeyDown={e => e.key === 'Enter' && handleAddExercise()}
          />
          <button 
            onClick={handleAddExercise} 
            className="bg-zinc-800 hover:bg-zinc-700 text-white px-6 py-2.5 rounded-xl transition-colors font-bold text-sm flex items-center gap-2 uppercase tracking-wider"
          >
            <Plus className="w-4 h-4" /> Add Row
          </button>
        </div>
      </div>

      <InactiveExercisesSection
        inactiveExercises={inactiveExercises}
        editedPlan={editedPlan}
        onPromptRemove={promptRemoveExercise}
        onReactivate={(ex) => toggleInactive(ex, false, true)}
      />

      <WeeklyVolumeSummary editedPlan={editedPlan} />

    <DeleteExerciseModal
      exerciseToDelete={exerciseToDelete}
      isDeleting={isDeleting}
      onClose={() => setExerciseToDelete(null)}
      onDeactivate={async (ex) => {
        setExerciseToDelete(null);
        await toggleInactive(ex, true, true);
      }}
      onConfirmDelete={confirmDeleteExercise}
    />
  </div>
);
};
