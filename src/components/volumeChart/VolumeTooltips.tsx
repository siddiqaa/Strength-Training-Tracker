import React from 'react';
import { Intensity } from '../../types';
import { SessionVolume } from '../../lib/workoutUtils';

export const INTENSITY_COLORS: Record<Intensity, string> = {
  Heavy: '#ef4444',
  Medium: '#f97316',
  Light: '#3b82f6',
};

export const formatLbs = (val: number): string => {
  if (val >= 1000000) {
    return `${(val / 1000000).toFixed(1)}M`;
  }
  if (val >= 1000) {
    return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
  }
  return val.toString();
};

export const CustomSessionTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const session: SessionVolume = payload[0].payload;
  if (!session) return null;

  const intensityColor = INTENSITY_COLORS[session.intensity] || '#e4e4e7';

  return (
    <div
      className="bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3.5 shadow-2xl z-[1000] min-w-[220px] max-w-[300px] backdrop-blur-md pointer-events-auto select-none"
      onMouseMove={(e) => e.stopPropagation()}
      onMouseEnter={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-zinc-800/80">
        <div>
          <div className="text-xs font-bold text-white tracking-tight">{session.fullDateStr}</div>
          <div className="text-[10px] text-zinc-500 font-mono">
            {session.exerciseCount} exercise{session.exerciseCount > 1 ? 's' : ''} • {session.totalReps} reps
          </div>
        </div>
        <span
          className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider border"
          style={{
            color: intensityColor,
            borderColor: `${intensityColor}40`,
            backgroundColor: `${intensityColor}15`,
          }}
        >
          {session.intensity}
        </span>
      </div>

      <div className="mb-2.5">
        <div className="text-[10px] uppercase tracking-widest font-black text-zinc-500">Session Volume</div>
        <div className="text-base font-black font-mono text-white flex items-baseline gap-1">
          {session.totalVolume.toLocaleString()}
          <span className="text-xs text-zinc-500 font-normal">lbs</span>
        </div>
      </div>

      {session.exercises && session.exercises.length > 0 && (
        <div
          className="space-y-1 pt-2 border-t border-zinc-800/60 max-h-36 overflow-y-auto pr-1"
          onWheel={(e) => e.stopPropagation()}
        >
          <div className="text-[9px] uppercase tracking-wider font-bold text-zinc-400 mb-1">Breakdown</div>
          {session.exercises.map((ex, idx) => (
            <div key={`${ex.exerciseName}-${idx}`} className="flex items-center justify-between text-[10px] py-0.5">
              <div className="flex items-center gap-1.5 min-w-0 pr-2">
                <span className="text-zinc-300 font-medium truncate max-w-[110px]" title={ex.exerciseName}>
                  {ex.exerciseName}
                </span>
                {ex.equipment && (
                  <span className="text-[8px] text-zinc-500 font-mono px-1 py-0.5 bg-zinc-900 border border-zinc-800 rounded flex-shrink-0" title={`Equipment: ${ex.equipment}`}>
                    {ex.equipment}
                  </span>
                )}
              </div>
              <span className="font-mono text-zinc-400 whitespace-nowrap">
                {ex.isBW && ex.volume === 0 ? (
                  <span className="text-zinc-500">{ex.reps} reps (BW)</span>
                ) : (
                  <span>
                    {ex.volume.toLocaleString()} <span className="text-zinc-600 text-[9px]">lbs</span>
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const CustomWeeklyTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  if (!item) return null;

  return (
    <div className="bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3.5 shadow-2xl z-[1000] min-w-[200px] backdrop-blur-md">
      <div className="text-xs font-bold text-white tracking-tight mb-1">Week of {label}</div>
      <div className="text-[10px] uppercase tracking-widest font-black text-zinc-500 mb-2">Total Weekly Volume</div>
      <div className="text-base font-black font-mono text-white flex items-baseline gap-1 mb-3">
        {item.totalVolume.toLocaleString()}
        <span className="text-xs text-zinc-500 font-normal">lbs</span>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-zinc-800/80">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-red-400 font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Heavy:
          </span>
          <span className="font-mono text-white font-bold">{item.Heavy.toLocaleString()} lbs</span>
        </div>
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-orange-400 font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span> Medium:
          </span>
          <span className="font-mono text-white font-bold">{item.Medium.toLocaleString()} lbs</span>
        </div>
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-blue-400 font-bold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> Light:
          </span>
          <span className="font-mono text-white font-bold">{item.Light.toLocaleString()} lbs</span>
        </div>
      </div>
    </div>
  );
};

export const CustomCumulativeTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  if (!item) return null;

  return (
    <div className="bg-zinc-950/95 border border-zinc-800 rounded-2xl p-3.5 shadow-2xl z-[1000] min-w-[210px] backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-zinc-800/80">
        <div className="text-xs font-bold text-white tracking-tight">{item.fullDateStr}</div>
        <span
          className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider border"
          style={{
            color: INTENSITY_COLORS[item.intensity as Intensity] || '#e4e4e7',
            borderColor: `${INTENSITY_COLORS[item.intensity as Intensity]}40`,
            backgroundColor: `${INTENSITY_COLORS[item.intensity as Intensity]}15`,
          }}
        >
          {item.intensity}
        </span>
      </div>

      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-widest font-black text-zinc-500">Cumulative Volume</div>
        <div className="text-base font-black font-mono text-white flex items-baseline gap-1">
          {item.cumulativeTotal.toLocaleString()}
          <span className="text-xs text-zinc-500 font-normal">lbs</span>
        </div>
        <div className="text-[10px] text-zinc-400 font-mono mt-0.5">
          +{item.sessionVolume.toLocaleString()} lbs this session
        </div>
      </div>

      <div className="space-y-1 pt-2 border-t border-zinc-800/80">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-red-400 font-medium">Heavy accumulated:</span>
          <span className="font-mono text-zinc-300">{item.cumulativeHeavy.toLocaleString()} lbs</span>
        </div>
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-orange-400 font-medium">Medium accumulated:</span>
          <span className="font-mono text-zinc-300">{item.cumulativeMedium.toLocaleString()} lbs</span>
        </div>
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-blue-400 font-medium">Light accumulated:</span>
          <span className="font-mono text-zinc-300">{item.cumulativeLight.toLocaleString()} lbs</span>
        </div>
      </div>
    </div>
  );
};
