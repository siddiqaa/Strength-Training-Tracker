import React, { useState } from 'react';
import { Workout, UserPlan, OperationType } from '../types';
import { db, handleFirestoreError } from '../lib/firebase';
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Trash2, Edit2, Check, X, Calendar, Dumbbell, Hash, Target, ChevronUp, ChevronDown } from 'lucide-react';
import { format } from 'date-fns';
import { isGoalAchieved, isRestPauseWorkout, formatRestPauseReps, getWorkoutTotalReps } from '../lib/workoutUtils';

interface LogManagerProps {
  workouts: Workout[];
  userPlan?: UserPlan | null;
}

export function LogManager({ workouts, userPlan }: LogManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Workout>>({});
  const [editDateString, setEditDateString] = useState<string>('');
  const [sortField, setSortField] = useState<'date' | 'exerciseName'>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const handleSort = (field: 'date' | 'exerciseName') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedWorkouts = [...workouts].sort((a, b) => {
    let comparison = 0;
    if (sortField === 'date') {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      comparison = dateA - dateB;
    } else {
      comparison = (a.exerciseName || '').localeCompare(b.exerciseName || '');
    }
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const handleStartEdit = (workout: Workout) => {
    setEditingId(workout.id);
    setEditData({ ...workout });
    if (workout.date) {
      setEditDateString(format(new Date(workout.date), 'yyyy-MM-dd'));
    } else {
      setEditDateString(format(new Date(), 'yyyy-MM-dd'));
    }
  };

  const handleSave = async (id: string) => {
    try {
      const workoutRef = doc(db, 'workouts', id);
      const { id: _, userId: __, ...updateValues } = editData;

      if (updateValues.weight !== undefined) updateValues.weight = Number(updateValues.weight);
      Object.keys(updateValues).forEach(k => {
        if (/^set\d+$/.test(k) && updateValues[k] !== undefined && updateValues[k] !== null) {
          updateValues[k] = Number(updateValues[k]);
        }
      });

      if (editDateString) {
        const parts = editDateString.split('-').map(Number);
        if (parts.length === 3 && !parts.some(isNaN)) {
          const [year, month, day] = parts;
          const origDate = editData.date ? new Date(editData.date) : new Date();
          const newDateObj = new Date(
            year,
            month - 1,
            day,
            origDate.getHours() || 12,
            origDate.getMinutes() || 0,
            origDate.getSeconds() || 0
          );
          updateValues.date = newDateObj.getTime();
        }
      }

      const existingWorkout = workouts.find(w => w.id === id);
      const mergedWorkout: Workout = {
        ...(existingWorkout || {}),
        ...updateValues,
        userId: existingWorkout?.userId || '',
        exerciseName: updateValues.exerciseName || existingWorkout?.exerciseName || '',
        weight: updateValues.weight !== undefined ? updateValues.weight : (existingWorkout?.weight || 0),
        intensity: (updateValues.intensity || existingWorkout?.intensity || 'Heavy') as any,
        date: updateValues.date || existingWorkout?.date || Date.now(),
      } as Workout;

      updateValues.goalAchieved = isGoalAchieved(mergedWorkout, userPlan || undefined);

      await updateDoc(workoutRef, updateValues as any);
      setEditingId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `workouts/${id}`);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      // Auto-reset confirmation after 3 seconds
      setTimeout(() => setConfirmDeleteId(null), 3000);
      return;
    }
    
    try {
      await deleteDoc(doc(db, 'workouts', id));
      setConfirmDeleteId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workouts/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Log Management</h2>
          <p className="text-zinc-500 text-sm">Review, edit, or remove individual performance entries.</p>
        </div>
      </div>

      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/50">
                <th 
                  className="p-2 sm:p-4 text-[8px] sm:text-[10px] font-black text-zinc-500 uppercase tracking-widest cursor-pointer hover:text-white transition-colors"
                  onClick={() => handleSort('date')}
                >
                  <div className="flex items-center gap-1">
                    Date
                    {sortField === 'date' && (
                      sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                    )}
                  </div>
                </th>
                <th 
                  className="p-2 sm:p-4 text-[8px] sm:text-[10px] font-black text-zinc-500 uppercase tracking-widest cursor-pointer hover:text-white transition-colors"
                  onClick={() => handleSort('exerciseName')}
                >
                  <div className="flex items-center gap-1">
                    Exercise
                    {sortField === 'exerciseName' && (
                      sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                    )}
                  </div>
                </th>
                <th className="p-2 sm:p-4 text-[8px] sm:text-[10px] font-black text-zinc-500 uppercase tracking-widest text-center">Sets/Reps</th>
                <th className="p-2 sm:p-4 text-[8px] sm:text-[10px] font-black text-zinc-500 uppercase tracking-widest text-center">Weight</th>
                <th className="p-2 sm:p-4 text-[8px] sm:text-[10px] font-black text-zinc-500 uppercase tracking-widest text-center">RPE</th>
                <th className="p-2 sm:p-4 text-[8px] sm:text-[10px] font-black text-zinc-500 uppercase tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {sortedWorkouts.map((workout) => {
                const isEditing = editingId === workout.id;
                const displayDate = workout.date ? format(new Date(workout.date), 'MMM dd, yyyy') : 'No Date';

                return (
                  <tr key={workout.id} className="hover:bg-zinc-900/30 transition-colors group">
                    <td className="p-2 sm:p-4">
                      {isEditing ? (
                        <input
                          type="date"
                          value={editDateString}
                          onChange={(e) => setEditDateString(e.target.value)}
                          className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                        />
                      ) : (
                        <div className={`flex items-center gap-1 sm:gap-2 text-[10px] sm:text-sm font-bold ${
                          workout.intensity === 'Heavy' ? 'text-red-500' :
                          workout.intensity === 'Light' ? 'text-blue-500' :
                          workout.intensity === 'Medium' ? 'text-orange-500' :
                          'text-zinc-400'
                        }`}>
                          <Calendar className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                            workout.intensity === 'Heavy' ? 'text-red-500/50' :
                            workout.intensity === 'Light' ? 'text-blue-500/50' :
                            workout.intensity === 'Medium' ? 'text-orange-500/50' :
                            'text-zinc-600'
                          }`} />
                          <span className="whitespace-nowrap">{displayDate}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-2 sm:p-4">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editData.exerciseName || ''}
                          onChange={(e) => setEditData({ ...editData, exerciseName: e.target.value })}
                          className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-blue-500 w-full"
                        />
                      ) : (
                        <div className="flex items-center gap-1 sm:gap-2">
                          <Dumbbell className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-500/50 hidden xs:block" />
                          <span className="text-white font-bold text-[10px] sm:text-sm line-clamp-1">{workout.exerciseName}</span>
                          {isRestPauseWorkout(workout) && (
                            <span
                              className="text-[8px] sm:text-[9px] font-black uppercase text-cyan-300 bg-cyan-500/15 border border-cyan-500/35 px-1.5 py-0.5 rounded flex-shrink-0"
                              title="Doggcrapp Rest-Pause"
                            >
                              RP
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-2 sm:p-4 text-center">
                      {isEditing ? (
                        <div className="flex items-center justify-center gap-1">
                          {(() => {
                            const isEditRP = editData.setStyle === 'rest-pause';
                            const setKeys: string[] = [];
                            if (isEditRP) {
                              setKeys.push('set1', 'set2', 'set3');
                            } else {
                              for (let i = 1; ; i++) {
                                const k = `set${i}`;
                                if (editData[k] !== undefined && editData[k] !== null) {
                                  setKeys.push(k);
                                } else {
                                  const hasHigher = Object.keys(editData).some(key => {
                                    const match = key.match(/^set(\d+)$/);
                                    return match && Number(match[1]) > i && editData[key] !== undefined;
                                  });
                                  if (!hasHigher) break;
                                  setKeys.push(k);
                                }
                              }
                              if (setKeys.length === 0) setKeys.push('set1', 'set2');
                            }
                            return setKeys.map((key, idx) => (
                              <React.Fragment key={key}>
                                {isEditRP && idx > 0 && <span className="text-cyan-500 text-xs font-mono">+</span>}
                                <input
                                  type="number"
                                  value={editData[key] || 0}
                                  onChange={(e) => setEditData({ ...editData, [key]: Number(e.target.value) })}
                                  className={`w-10 bg-zinc-900 border rounded px-1 py-1 text-center text-xs text-white ${
                                    isEditRP ? 'border-cyan-500/40' : 'border-zinc-700'
                                  }`}
                                  title={isEditRP ? `Mini-set ${idx + 1}` : `Set ${idx + 1}`}
                                />
                              </React.Fragment>
                            ));
                          })()}
                        </div>
                      ) : isRestPauseWorkout(workout) ? (
                        <div className="flex items-center justify-center gap-1 text-[10px] sm:text-sm font-mono text-white">
                          <span>{formatRestPauseReps(workout)}</span>
                          <span className="text-cyan-400 text-[9px] sm:text-xs font-bold">
                            ({getWorkoutTotalReps(workout)})
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1 text-[10px] sm:text-sm font-mono text-white">
                          {(() => {
                            const setVals: (number | string)[] = [];
                            for (let i = 1; ; i++) {
                              const val = workout[`set${i}`];
                              if (val !== undefined && val !== null && val !== '') {
                                setVals.push(val);
                              } else {
                                const hasHigher = Object.keys(workout).some(k => {
                                  const match = k.match(/^set(\d+)$/);
                                  return match && Number(match[1]) > i && workout[k] !== undefined && workout[k] !== null && workout[k] !== '';
                                });
                                if (!hasHigher) break;
                              }
                            }
                            return setVals.map((v, idx) => (
                              <React.Fragment key={idx}>
                                {idx > 0 && <span className="text-zinc-600">/</span>}
                                <span>{v}</span>
                              </React.Fragment>
                            ));
                          })()}
                        </div>
                      )}
                    </td>
                    <td className="p-2 sm:p-4 text-center">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editData.weight || 0}
                          onChange={(e) => setEditData({ ...editData, weight: Number(e.target.value) })}
                          className="w-16 bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-center text-xs text-white mx-auto"
                        />
                      ) : (
                        <div className="flex items-center justify-center gap-0.5 sm:gap-1 text-[10px] sm:text-sm">
                          {workout.isBW ? (
                            <span className="text-orange-400 font-mono font-bold">BW</span>
                          ) : (
                            <>
                              <span className="text-white font-mono">{workout.weight}</span>
                              <span className="text-zinc-600 text-[8px] sm:text-[10px] uppercase font-black">Lbs</span>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-2 sm:p-4 text-center">
                      {isEditing ? (
                        <select
                          value={editData.rpe || 'M'}
                          onChange={(e) => setEditData({ ...editData, rpe: e.target.value as any })}
                          className="bg-zinc-900 border border-zinc-700 rounded px-1 py-1 text-xs text-white mx-auto"
                        >
                          <option value="E">Easy</option>
                          <option value="M">Med</option>
                          <option value="H">Hard</option>
                        </select>
                      ) : (
                        <div className={`inline-flex items-center gap-1 px-1 sm:px-2 py-0.5 rounded font-mono text-[8px] sm:text-xs ${
                          workout.rpe === 'E' ? 'bg-green-500/10 border border-green-500/20 text-green-500' :
                          workout.rpe === 'M' ? 'bg-yellow-500/10 border border-yellow-500/20 text-yellow-500' :
                          'bg-red-500/10 border border-red-500/20 text-red-500'
                        }`}>
                          {workout.rpe}
                        </div>
                      )}
                    </td>
                    <td className="p-2 sm:p-4">
                      <div className="flex items-center justify-end gap-1 sm:gap-2">
                        {isEditing ? (
                          <>
                            <button
                              onClick={() => handleSave(workout.id)}
                              className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-colors"
                              title="Save Changes"
                            >
                              <Check className="w-3 h-3 sm:w-4 sm:h-4" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="p-1 text-zinc-500 hover:bg-zinc-800 rounded-lg transition-colors"
                              title="Cancel"
                            >
                              <X className="w-3 h-3 sm:w-4 sm:h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => handleStartEdit(workout)}
                              className="p-1 text-zinc-500 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
                              title="Edit Log"
                            >
                              <Edit2 className="w-3 h-3 sm:w-4 sm:h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(workout.id)}
                              className={`p-1 rounded-lg transition-all flex items-center gap-1 ${
                                confirmDeleteId === workout.id 
                                  ? 'bg-red-500 text-white px-1.5' 
                                  : 'text-zinc-500 hover:text-red-500 hover:bg-red-500/10'
                              }`}
                              title={confirmDeleteId === workout.id ? "Click again to confirm" : "Delete Log"}
                            >
                              <Trash2 className="w-3 h-3 sm:w-4 sm:h-4" />
                              {confirmDeleteId === workout.id && (
                                <span className="text-[8px] font-black uppercase tracking-tighter">Confirm?</span>
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {workouts.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <Hash className="w-8 h-8 text-zinc-800" />
                      <p className="text-zinc-500 font-medium">No log entries found. Start training to see data here.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
