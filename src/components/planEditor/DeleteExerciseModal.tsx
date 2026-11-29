import React from 'react';
import { AlertCircle, X, Archive, Trash2 } from 'lucide-react';

interface DeleteExerciseModalProps {
  exerciseToDelete: string | null;
  isDeleting: boolean;
  onClose: () => void;
  onDeactivate: (exercise: string) => Promise<void>;
  onConfirmDelete: (exercise: string) => Promise<void>;
}

export const DeleteExerciseModal: React.FC<DeleteExerciseModalProps> = ({
  exerciseToDelete,
  isDeleting,
  onClose,
  onDeactivate,
  onConfirmDelete,
}) => {
  if (!exerciseToDelete) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
        <div className="flex items-center justify-between text-white">
          <h3 className="text-lg font-black tracking-tight flex items-center gap-2 text-red-500">
            <AlertCircle className="w-5 h-5" />
            Remove Exercise
          </h3>
          <button 
            onClick={onClose}
            className="text-zinc-500 hover:text-white transition-colors"
            disabled={isDeleting}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-zinc-300">
          How would you like to handle <span className="font-bold text-white">"{exerciseToDelete}"</span>?
        </p>
        
        <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
            <Archive className="w-4 h-4" />
            <span>Recommended: Deactivate Exercise</span>
          </div>
          <p className="text-xs text-zinc-400">
            Removes it from your active daily workout lists. All previous workout logs, volume history, and charts remain intact, and you can reactivate it anytime.
          </p>
        </div>

        <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-red-400">
            <Trash2 className="w-4 h-4" />
            <span>Permanent Deletion</span>
          </div>
          <p className="text-xs text-zinc-400">
            Permanently wipes this exercise and deletes all historical logged workouts for it.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2 justify-end">
          <button 
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2.5 bg-zinc-800 text-zinc-300 text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-zinc-700 transition-colors order-3 sm:order-1"
          >
            Cancel
          </button>
          <button 
            onClick={() => onDeactivate(exerciseToDelete)}
            disabled={isDeleting}
            className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-black uppercase tracking-wider rounded-xl transition-colors flex items-center justify-center gap-2 order-1 sm:order-2"
          >
            <Archive className="w-4 h-4" />
            Deactivate (Keep Logs)
          </button>
          <button 
            onClick={() => onConfirmDelete(exerciseToDelete)}
            disabled={isDeleting}
            className="px-4 py-2.5 bg-red-600 text-white text-xs font-black uppercase tracking-wider rounded-xl hover:bg-red-500 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 order-2 sm:order-3"
          >
            {isDeleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  );
};
