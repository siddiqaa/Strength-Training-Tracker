import React from 'react';

interface CustomProgressTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  hoveredIntensity?: string | null;
  mouseYRatio?: number;
  yScaleMode?: 'absolute' | 'percent';
}

export const CustomProgressTooltip: React.FC<CustomProgressTooltipProps> = ({
  active,
  payload,
  label,
  hoveredIntensity,
  mouseYRatio = 0.5,
  yScaleMode = 'absolute',
}) => {
  if (!active || !payload || !payload.length) return null;

  const validItems = payload.filter((item: any) => item.value !== undefined && item.value !== null);
  if (validItems.length === 0) return null;

  let selectedItem = null;

  if (hoveredIntensity) {
    selectedItem = validItems.find((item: any) => (item.name || item.dataKey) === hoveredIntensity);
  }

  if (!selectedItem) {
    if (validItems.length === 1) {
      selectedItem = validItems[0];
    } else {
      const weights = validItems.map((item: any) => Number(item.value)).filter((v: number) => !isNaN(v));
      const minW = Math.min(...weights);
      const maxW = Math.max(...weights);

      let closestItem = validItems[0];
      let minDiff = Infinity;

      validItems.forEach((item: any) => {
        const val = Number(item.value);
        if (!isNaN(val)) {
          const itemRatio = minW === maxW ? 0.5 : (val - minW) / (maxW - minW);
          const diff = Math.abs(itemRatio - (mouseYRatio ?? 0.5));
          if (diff < minDiff) {
            minDiff = diff;
            closestItem = item;
          }
        }
      });

      selectedItem = closestItem;
    }
  }

  const intensity = selectedItem.name || selectedItem.dataKey;
  const plotValue = selectedItem.value;
  const rpe = selectedItem.payload?.[`${intensity}_rpe`];
  const ga = selectedItem.payload?.[`${intensity}_ga`];
  const isBW = selectedItem.payload?.[`${intensity}_isBW`];
  const isRP = !!selectedItem.payload?.[`${intensity}_isRP`];
  const reps = selectedItem.payload?.[`${intensity}_reps`];
  const sets = selectedItem.payload?.[`${intensity}_sets`];
  const rawValue = selectedItem.payload?.[`${intensity}_raw`] ?? plotValue;
  const isPercent = yScaleMode === 'percent' || selectedItem.payload?.[`${intensity}_pct`] !== undefined;

  let weightColorClass = 'text-orange-400';
  if (rpe === 'E') weightColorClass = 'text-green-500';
  else if (rpe === 'M') weightColorClass = 'text-yellow-500';
  else if (rpe === 'H') weightColorClass = 'text-red-500';

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 shadow-xl z-[1000] flex flex-col gap-0.5 min-w-[130px]">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold text-white tracking-tight">{label} • {intensity}</div>
        <div className="flex items-center gap-1">
          {isRP && (
            <span className="text-[8px] font-black bg-cyan-500/20 text-cyan-300 px-1 rounded uppercase tracking-tighter">RP</span>
          )}
          {ga && (
            <span className="text-[8px] font-black bg-emerald-500/20 text-emerald-500 px-1 rounded uppercase tracking-tighter">GA</span>
          )}
        </div>
      </div>

      {isPercent ? (
        <div className={`text-xs font-mono font-bold ${weightColorClass} flex items-baseline gap-1.5`}>
          <span>{plotValue}%</span>
          <span className="text-zinc-500 font-normal text-[10px]">
            ({rawValue} {isBW ? 'reps BW' : 'lbs'})
          </span>
        </div>
      ) : isBW ? (
        <div className={`text-xs font-mono font-bold ${weightColorClass}`}>
          {plotValue} <span className="text-zinc-500 font-normal text-[10px]">reps (BW)</span>
        </div>
      ) : (
        <div className={`text-xs font-mono font-bold ${weightColorClass}`}>{plotValue} lbs</div>
      )}

      {reps !== undefined && reps !== null && (
        <div className="text-xs font-mono text-zinc-400">
          {sets && sets !== String(reps) ? (
            <>
              <span className="text-zinc-300 font-semibold">{sets}</span>{' '}
              <span className="text-zinc-500 text-[10px]">({reps} reps)</span>
            </>
          ) : (
            <span className="text-zinc-300 font-semibold">{reps} reps</span>
          )}
        </div>
      )}
    </div>
  );
};
