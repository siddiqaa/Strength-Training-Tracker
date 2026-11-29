import React, { useState } from 'react';
import { UserPlan } from '../../types';
import { Archive, ChevronDown, ChevronUp, Trash2, RotateCcw } from 'lucide-react';

interface InactiveExercisesSectionProps {
  inactiveExercises: string[];
  editedPlan: UserPlan;
  onPromptRemove: (exercise: string) => void;
  onReactivate: (exercise: string) => void;
}

export const InactiveExercisesSection: React.FC<InactiveExercisesSectionProps> = ({
  inactiveExercises,
  editedPlan,
  onPromptRemove,
  onReactivate,
}) => {
  const [showInactive, setShowInactive] = useState(false);

  return (
    <div className="mt-6 border border-zinc-800 rounded-2xl overflow-hidden bg-zinc-900/20">
      <button
        type="button"
        onClick={() => setShowInactive(!showInactive)}
        className="flex items-center justify-between w-full p-4 bg-zinc-900/40 hover:bg-zinc-900/70 transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 bg-zinc-800/80 rounded-xl text-zinc-400">
            <Archive className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-white uppercase tracking-wider">
                Inactive Exercises
              </span>
              <span className="text-xs font-mono font-bold bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full">
                {inactiveExercises.length}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Removed from daily workout views. Past logs, personal records, and configurations are preserved.
            </p>
          </div>
        </div>
        {showInactive ? (
          <ChevronUp className="w-5 h-5 text-zinc-500" />
        ) : (
          <ChevronDown className="w-5 h-5 text-zinc-500" />
        )}
      </button>

      {showInactive && (
        <div className="p-4 border-t border-zinc-800/60 bg-zinc-950/40">
          {inactiveExercises.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500 font-mono">
              No inactive exercises. Click the Archive icon on any exercise row above to pause it without losing logs.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {inactiveExercises.map((exercise) => {
                const meta = editedPlan.exerciseMetadata?.[exercise];
                const hasHeavy = !!editedPlan.Heavy?.[exercise];
                const hasLight = !!editedPlan.Light?.[exercise];
                const hasMedium = !!editedPlan.Medium?.[exercise];

                return (
                  <div
                    key={exercise}
                    className="p-4 bg-zinc-900/60 border border-zinc-800/80 rounded-xl flex flex-col justify-between gap-3 hover:border-zinc-700 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold text-white">
                          {exercise}
                        </span>
                        <span className="text-[10px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-md flex-shrink-0">
                          Inactive
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        {meta?.equipment && (
                          <span className="font-mono bg-zinc-950 text-zinc-400 border border-zinc-800 px-2 py-0.5 rounded capitalize">
                            {meta.equipment}
                          </span>
                        )}
                        {meta?.muscleGroup && (
                          <span className="bg-zinc-950 text-zinc-400 border border-zinc-800 px-2 py-0.5 rounded">
                            {meta.muscleGroup}
                          </span>
                        )}
                        {meta?.pushPull && (
                          <span className="bg-zinc-950 text-zinc-400 border border-zinc-800 px-2 py-0.5 rounded">
                            {meta.pushPull}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500 pt-0.5">
                        <span>Configured:</span>
                        {hasHeavy && <span className="text-red-400 font-bold">Heavy</span>}
                        {hasLight && <span className="text-blue-400 font-bold">Light</span>}
                        {hasMedium && <span className="text-orange-400 font-bold">Medium</span>}
                        {!hasHeavy && !hasLight && !hasMedium && <span className="text-zinc-600">None</span>}
                      </div>

                      {meta?.notes && (
                        <p className="text-[11px] text-zinc-500 italic line-clamp-1">
                          "{meta.notes}"
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => onPromptRemove(exercise)}
                        className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-zinc-800 transition-colors text-xs flex items-center gap-1.5"
                        title="Delete permanently (removes logs)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onReactivate(exercise)}
                        className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-xs font-black uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 active:scale-95"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reactivate
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
