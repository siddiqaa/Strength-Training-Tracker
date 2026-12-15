import React from 'react';
import { UserPlan, PlannedSet } from '../../types';
import { calculateEffectiveWeight } from '../../lib/workoutUtils';

interface WeeklyVolumeSummaryProps {
  editedPlan: UserPlan;
}

export const WeeklyVolumeSummary: React.FC<WeeklyVolumeSummaryProps> = ({ editedPlan }) => {
  const getVol = (set: PlannedSet | undefined, exercise: string, intensity: 'Heavy' | 'Light' | 'Medium') => {
    if (!set) return 0;
    const reps = parseInt(set.reps) || 0;
    const equipment = editedPlan.exerciseMetadata?.[exercise]?.equipment;
    const effWeight = calculateEffectiveWeight(set.weight, equipment, set.isBW);
    if (intensity === 'Light' && set.setStyle === 'rest-pause') {
      return reps * effWeight;
    }
    return set.sets * reps * effWeight;
  };

  const volumeData = Object.keys(editedPlan.exerciseMetadata || {}).reduce((acc, exercise) => {
    const meta = editedPlan.exerciseMetadata![exercise];
    if (meta.isInactive) return acc;
    if (meta.muscleGroup && meta.pushPull) {
      const key = `${meta.pushPull}-${meta.muscleGroup}`;
      if (!acc[key]) {
        acc[key] = {
          pushPull: meta.pushPull,
          muscleGroup: meta.muscleGroup,
          heavy: 0,
          light: 0,
          medium: 0,
          heavyVol: 0,
          lightVol: 0,
          mediumVol: 0,
        };
      }
      
      const lightTarget = editedPlan.Light[exercise];
      acc[key].heavy += editedPlan.Heavy[exercise]?.sets || 0;
      acc[key].light += lightTarget ? (lightTarget.setStyle === 'rest-pause' ? 1 : lightTarget.sets) : 0;
      acc[key].medium += editedPlan.Medium[exercise]?.sets || 0;

      acc[key].heavyVol += getVol(editedPlan.Heavy[exercise], exercise, 'Heavy');
      acc[key].lightVol += getVol(lightTarget, exercise, 'Light');
      acc[key].mediumVol += getVol(editedPlan.Medium[exercise], exercise, 'Medium');
    }
    return acc;
  }, {} as Record<string, { pushPull: string, muscleGroup: string, heavy: number, light: number, medium: number, heavyVol: number, lightVol: number, mediumVol: number }>);
  
  const sortedData = Object.values(volumeData)
    .sort((a, b) => {
      if (a.pushPull !== b.pushPull) return b.pushPull.localeCompare(a.pushPull);
      return a.muscleGroup.localeCompare(b.muscleGroup);
    })
    .map(d => ({ 
      ...d, 
      total: d.heavy + d.light + d.medium,
      totalVol: d.heavyVol + d.lightVol + d.mediumVol 
    }));

  const groups: Record<string, typeof sortedData> = sortedData.reduce((acc, row) => {
    if (!acc[row.pushPull]) acc[row.pushPull] = [];
    acc[row.pushPull].push(row);
    return acc;
  }, {} as Record<string, typeof sortedData>);

  const totals = sortedData.reduce((acc, row) => {
    acc.heavy += row.heavy;
    acc.light += row.light;
    acc.medium += row.medium;
    acc.total += row.total;
    acc.heavyVol += row.heavyVol;
    acc.lightVol += row.lightVol;
    acc.mediumVol += row.mediumVol;
    acc.totalVol += row.totalVol;
    return acc;
  }, { heavy: 0, light: 0, medium: 0, total: 0, heavyVol: 0, lightVol: 0, mediumVol: 0, totalVol: 0 });

  const formatCell = (sets: number, vol: number) => (
    <div className="flex flex-col">
      <span>{sets} sets</span>
      {vol > 0 && <span className="text-[10px] text-zinc-500">{vol.toLocaleString()}</span>}
    </div>
  );

  return (
    <div className="mt-8 border border-zinc-800 rounded-2xl overflow-hidden bg-zinc-900/30">
      <div className="bg-zinc-900 border-b border-zinc-800 p-4">
        <h3 className="text-lg font-black text-white tracking-tight">Weekly Set Volume by Push/Pull & Muscle Group</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead>
            <tr className="bg-zinc-900/50 border-b border-zinc-800 text-xs font-black uppercase tracking-widest text-zinc-500">
              <th className="p-3 w-[15%]">Push or Pull</th>
              <th className="p-3 w-[25%]">Muscle Group</th>
              <th className="p-3 w-[15%]">Day 1 (Heavy)</th>
              <th className="p-3 w-[15%]">Day 2 (Light)</th>
              <th className="p-3 w-[15%]">Day 3 (Medium)</th>
              <th className="p-3 w-[15%]">Total Weekly Sets</th>
            </tr>
          </thead>
          <tbody>
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-zinc-500 font-mono text-xs uppercase tracking-widest">
                  Assign metadata to exercises to view volume metrics
                </td>
              </tr>
            ) : (
              <>
                {Object.entries(groups).map(([groupName, rows]) => {
                  const subtotal = rows.reduce((acc, row) => {
                    acc.heavy += row.heavy;
                    acc.light += row.light;
                    acc.medium += row.medium;
                    acc.total += row.total;
                    acc.heavyVol += row.heavyVol;
                    acc.lightVol += row.lightVol;
                    acc.mediumVol += row.mediumVol;
                    acc.totalVol += row.totalVol;
                    return acc;
                  }, { heavy: 0, light: 0, medium: 0, total: 0, heavyVol: 0, lightVol: 0, mediumVol: 0, totalVol: 0 });

                  return (
                    <React.Fragment key={groupName}>
                      {rows.map((row) => (
                        <tr key={`${row.pushPull}-${row.muscleGroup}`} className="border-b border-zinc-800/50 hover:bg-zinc-900/50 transition-colors text-sm text-zinc-300">
                          <td className="p-3 font-bold">{row.pushPull}</td>
                          <td className="p-3">{row.muscleGroup}</td>
                          <td className="p-3 font-mono">{formatCell(row.heavy, row.heavyVol)}</td>
                          <td className="p-3 font-mono">{formatCell(row.light, row.lightVol)}</td>
                          <td className="p-3 font-mono">{formatCell(row.medium, row.mediumVol)}</td>
                          <td className="p-3 font-mono font-bold text-white">{formatCell(row.total, row.totalVol)}</td>
                        </tr>
                      ))}
                      <tr className="bg-blue-900/10 text-xs font-black border-b border-blue-900/20">
                        <td className="p-2 pl-3 uppercase tracking-widest text-blue-400" colSpan={2}>Subtotal {groupName}</td>
                        <td className="p-2 font-mono text-blue-300/70">{formatCell(subtotal.heavy, subtotal.heavyVol)}</td>
                        <td className="p-2 font-mono text-blue-300/70">{formatCell(subtotal.light, subtotal.lightVol)}</td>
                        <td className="p-2 font-mono text-blue-300/70">{formatCell(subtotal.medium, subtotal.mediumVol)}</td>
                        <td className="p-2 font-mono text-blue-300">{formatCell(subtotal.total, subtotal.totalVol)}</td>
                      </tr>
                    </React.Fragment>
                  );
                })}
                <tr className="bg-zinc-900/80 text-sm text-white font-black border-t-2 border-zinc-700">
                  <td className="p-3 uppercase tracking-widest text-zinc-400" colSpan={2}>Daily Totals</td>
                  <td className="p-3 font-mono text-orange-500">{formatCell(totals.heavy, totals.heavyVol)}</td>
                  <td className="p-3 font-mono text-blue-500">{formatCell(totals.light, totals.lightVol)}</td>
                  <td className="p-3 font-mono text-yellow-500">{formatCell(totals.medium, totals.mediumVol)}</td>
                  <td className="p-3 font-mono text-white">{formatCell(totals.total, totals.totalVol)}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
