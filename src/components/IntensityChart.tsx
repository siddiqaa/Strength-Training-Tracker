import React, { useState, useMemo } from 'react';
import { Workout, Intensity } from '../types';
import { getOrderedExerciseNames, isGoalAchieved, isBWTarget, getWorkoutTotalReps, getWorkoutPlotValue, filterLast60DaysWorkouts, isRestPauseWorkout } from '../lib/workoutUtils';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, Maximize2, Minimize2 } from 'lucide-react';
import { useProgressScaleMode, YScaleMode } from './progressChart/useProgressScaleMode';

const CustomIntensityTooltip = ({ active, payload, hoveredExercise, mouseYRatio, yScaleMode }: any) => {
  if (!active || !payload || !payload.length) return null;

  const validItems = payload.filter((item: any) => item.value !== undefined && item.value !== null);
  if (validItems.length === 0) return null;

  let selectedItem = null;

  if (hoveredExercise) {
    selectedItem = validItems.find((item: any) => (item.name || item.dataKey) === hoveredExercise);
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

  const exerciseName = selectedItem.name || selectedItem.dataKey;
  const plotValue = selectedItem.value;
  const rpe = selectedItem.payload?.[`${exerciseName}_rpe`];
  const ga = selectedItem.payload?.[`${exerciseName}_ga`];
  const isBW = selectedItem.payload?.[`${exerciseName}_isBW`];
  const isRP = !!selectedItem.payload?.[`${exerciseName}_isRP`];
  const rawValue = selectedItem.payload?.[`${exerciseName}_raw`] ?? plotValue;
  const isPercent = yScaleMode === 'percent' || selectedItem.payload?.[`${exerciseName}_pct`] !== undefined;

  let weightColorClass = 'text-orange-400';
  if (rpe === 'E') weightColorClass = 'text-green-500';
  else if (rpe === 'M') weightColorClass = 'text-yellow-500';
  else if (rpe === 'H') weightColorClass = 'text-red-500';

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 shadow-xl z-[1000] flex flex-col gap-0.5 min-w-[130px]">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold text-white tracking-tight">{exerciseName}</div>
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
    </div>
  );
};

const SingleIntensityChart: React.FC<{
  intensity: Intensity;
  workouts: Workout[];
  userPlan?: any;
  isExpanded: boolean;
  onToggleExpand: () => void;
  yScaleMode: YScaleMode;
  onToggleYScale: () => void;
}> = ({ intensity, workouts, userPlan, isExpanded, onToggleExpand, yScaleMode, onToggleYScale }) => {
  const [hoveredExercise, setHoveredExercise] = useState<string | null>(null);
  const [mouseYRatio, setMouseYRatio] = useState<number>(0.5);

  const rawChartData = useMemo(() => {
    const dataByDate = new Map<string, any>();
    const recentWorkouts = filterLast60DaysWorkouts(workouts);
    
    const intensityWorkouts = recentWorkouts
      .filter(w => w.intensity === intensity && w.date)
      .sort((a, b) => a.date - b.date);

    intensityWorkouts.forEach(w => {
      const dateObj = new Date(w.date);
      const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      
      if (!dataByDate.has(dateStr)) {
        dataByDate.set(dateStr, {
          date: dateStr,
          timestamp: w.date,
        });
      }
      
      const isBw = isBWTarget(w.exerciseName, w.intensity, userPlan, w);
      const totalReps = getWorkoutTotalReps(w);
      const plotVal = getWorkoutPlotValue(w, userPlan);

      const entry = dataByDate.get(dateStr);
      entry[w.exerciseName] = plotVal;
      entry[`${w.exerciseName}_raw`] = plotVal;
      entry[`${w.exerciseName}_rpe`] = w.rpe;
      entry[`${w.exerciseName}_ga`] = w.goalAchieved ?? isGoalAchieved(w, userPlan);
      entry[`${w.exerciseName}_isBW`] = isBw;
      entry[`${w.exerciseName}_isRP`] = isRestPauseWorkout(w);
      entry[`${w.exerciseName}_reps`] = totalReps;
    });

    return Array.from(dataByDate.values()).sort((a, b) => a.timestamp - b.timestamp);
  }, [workouts, intensity, userPlan]);

  const availableExercises = useMemo(() => {
    const exercises = new Set<string>();
    rawChartData.forEach(d => {
      Object.keys(d).forEach(k => {
        if (
          k !== 'date' && 
          k !== 'timestamp' && 
          !k.endsWith('_raw') && 
          !k.endsWith('_rpe') && 
          !k.endsWith('_ga') && 
          !k.endsWith('_isBW') && 
          !k.endsWith('_isRP') && 
          !k.endsWith('_reps') &&
          !k.endsWith('_pct')
        ) {
          exercises.add(k);
        }
      });
    });
    
    if (userPlan) {
      const orderedNames = getOrderedExerciseNames(
        userPlan.exerciseOrder,
        Array.from(exercises)
      );
      return orderedNames.filter(ex => exercises.has(ex));
    }

    return Array.from(exercises).sort();
  }, [rawChartData, userPlan]);

  // Find maximum plot value in this intensity session across all exercises
  const maxPlotValue = useMemo(() => {
    let max = 0;
    rawChartData.forEach(d => {
      availableExercises.forEach(ex => {
        const val = Number(d[ex]);
        if (!isNaN(val) && val > max) {
          max = val;
        }
      });
    });
    return max;
  }, [rawChartData, availableExercises]);

  const chartData = useMemo(() => {
    if (yScaleMode !== 'percent' || maxPlotValue <= 0) {
      return rawChartData;
    }

    return rawChartData.map(d => {
      const scaledEntry: any = { ...d };
      availableExercises.forEach(ex => {
        if (d[ex] !== undefined && d[ex] !== null) {
          const rawVal = Number(d[ex]);
          if (!isNaN(rawVal)) {
            const pct = Number(((rawVal / maxPlotValue) * 100).toFixed(1));
            scaledEntry[ex] = pct;
            scaledEntry[`${ex}_pct`] = pct;
            scaledEntry[`${ex}_raw`] = rawVal;
          }
        }
      });
      return scaledEntry;
    });
  }, [rawChartData, yScaleMode, maxPlotValue, availableExercises]);

  const CustomDot = (props: any) => {
    const { cx, cy, payload, dataKey, value } = props;
    if (value === undefined || value === null || cx === undefined || cy === undefined) return null;

    const rpe = payload[`${dataKey}_rpe`];
    const ga = payload[`${dataKey}_ga`];
    const isRP = !!payload[`${dataKey}_isRP`];
    
    const rpeColors = {
      E: '#22c55e',
      M: '#eab308',
      H: '#ef4444'
    };
    
    const rpeColor = rpeColors[rpe as keyof typeof rpeColors] || '#f97316';
    const fill = ga ? rpeColor : '#18181b';

    if (isRP) {
      return (
        <rect
          x={cx - 4}
          y={cy - 4}
          width={8}
          height={8}
          rx={1}
          fill={fill}
          stroke={rpeColor}
          strokeWidth={2}
          onMouseEnter={() => setHoveredExercise(dataKey)}
          style={{ cursor: 'pointer' }}
        />
      );
    }

    return (
      <circle 
        cx={cx} 
        cy={cy} 
        r={4} 
        fill={fill} 
        stroke={rpeColor} 
        strokeWidth={2}
        onMouseEnter={() => setHoveredExercise(dataKey)}
        style={{ cursor: 'pointer' }}
      />
    );
  };

  const CustomActiveDot = (props: any) => {
    const { cx, cy, payload, dataKey, stroke } = props;
    if (cx === undefined || cy === undefined) return null;
    const isRP = !!payload?.[`${dataKey}_isRP`];
    if (isRP) {
      return (
        <rect
          x={cx - 5}
          y={cy - 5}
          width={10}
          height={10}
          rx={1}
          fill="#18181b"
          stroke={stroke}
          strokeWidth={2}
          onMouseEnter={() => setHoveredExercise(dataKey)}
          style={{ cursor: 'pointer' }}
        />
      );
    }
    return (
      <circle
        cx={cx}
        cy={cy}
        r={5}
        fill="#18181b"
        stroke={stroke}
        strokeWidth={2}
        onMouseEnter={() => setHoveredExercise(dataKey)}
        style={{ cursor: 'pointer' }}
      />
    );
  };

  const badgeColor = intensity === 'Heavy' 
    ? 'bg-red-500/10 text-red-400 border-red-500/20' 
    : intensity === 'Medium' 
    ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' 
    : 'bg-blue-500/10 text-blue-400 border-blue-500/20';

  const dotColor = intensity === 'Heavy' ? 'bg-red-500' : intensity === 'Medium' ? 'bg-orange-500' : 'bg-blue-500';

  const yDomain = useMemo(() => {
    if (yScaleMode === 'percent') {
      return [
        (dataMin: number) => {
          if (!isFinite(dataMin) || dataMin >= 100) return 0;
          return Math.max(0, Math.floor((dataMin - 5) / 10) * 10);
        },
        100
      ];
    }
    return ['auto', 'auto'];
  }, [yScaleMode]);

  return (
    <div className={`bg-zinc-950/60 border border-zinc-800/80 rounded-2xl p-4 sm:p-6 flex flex-col justify-between shadow-lg transition-all duration-300 ${
      isExpanded ? 'lg:col-span-3 border-blue-500/40 ring-1 ring-blue-500/20' : 'lg:col-span-1'
    }`}>
      <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${dotColor}`}></span>
          <h3 className="text-base font-bold text-white tracking-tight">
            {intensity} Intensity
          </h3>
          <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${badgeColor}`}>
            {intensity}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Alternate Y Scaling Option */}
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5 text-[10px] font-mono select-none">
            <button
              type="button"
              onClick={onToggleYScale}
              className={`px-2 py-0.5 rounded transition-all ${
                yScaleMode === 'absolute'
                  ? 'bg-zinc-800 text-white font-bold shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title="Show absolute values (lbs/reps)"
            >
              lb
            </button>
            <button
              type="button"
              onClick={onToggleYScale}
              className={`px-2 py-0.5 rounded transition-all flex items-center justify-center ${
                yScaleMode === 'percent'
                  ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40 font-bold shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title="Scale Y-axis where largest value is 100% and rest are % of 100"
            >
              %
            </button>
          </div>

          <button
            onClick={onToggleExpand}
            className="hidden lg:flex p-1.5 text-zinc-400 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors items-center gap-1.5 text-xs font-mono font-medium"
            title={isExpanded ? "Collapse to grid" : "Expand to full width"}
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-blue-400" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Full Width</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div 
        className={`${isExpanded ? 'h-[360px]' : 'h-[260px]'} w-full transition-all duration-300`}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.height > 0) {
            const y = e.clientY - rect.top;
            const ratio = Math.max(0, Math.min(1, 1 - (y / rect.height)));
            setMouseYRatio(ratio);
          }
        }}
        onMouseLeave={() => {
          setHoveredExercise(null);
          setMouseYRatio(0.5);
        }}
      >
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 15, right: 15, bottom: 5, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis 
                dataKey="date" 
                stroke="#52525b" 
                fontSize={10} 
                tickMargin={8} 
                axisLine={false} 
                tickLine={false} 
              />
              <YAxis 
                stroke="#52525b" 
                fontSize={10} 
                tickMargin={8} 
                axisLine={false} 
                tickLine={false}
                domain={yDomain}
                tickFormatter={yScaleMode === 'percent' ? (val: number) => `${Math.round(val)}%` : undefined}
              />
              <Tooltip 
                content={
                  <CustomIntensityTooltip 
                    hoveredExercise={hoveredExercise} 
                    mouseYRatio={mouseYRatio} 
                    yScaleMode={yScaleMode}
                  />
                }
                shared={false}
                wrapperStyle={{ zIndex: 1000 }}
              />
              
              {availableExercises.map((ex, index) => {
                const colors = ['#ef4444', '#3b82f6', '#f97316', '#8b5cf6', '#10b981', '#ec4899', '#14b8a6', '#f43f5e', '#84cc16', '#6366f1'];
                const color = colors[index % colors.length];
                return (
                  <Line 
                    key={ex}
                    type="monotone" 
                    dataKey={ex} 
                    stroke={color} 
                    strokeWidth={2.5}
                    connectNulls
                    dot={<CustomDot />}
                    activeDot={<CustomActiveDot />}
                    onMouseEnter={() => setHoveredExercise(ex)}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-zinc-600 font-mono text-xs uppercase tracking-widest">
            No data logged yet
          </div>
        )}
      </div>
    </div>
  );
};

export function IntensityChart({ workouts, userPlan }: { workouts: Workout[], userPlan?: any }) {
  const [expandedIntensity, setExpandedIntensity] = useState<Intensity | null>(null);
  const [yScaleMode, setYScaleMode] = useProgressScaleMode();

  if (workouts.length === 0) return null;

  const intensities: Intensity[] = ['Heavy', 'Medium', 'Light'];

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-6 sm:p-8 shadow-xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-3">
          <Activity className="w-5 h-5 text-blue-500" />
          INTENSITY TRACKER
        </h2>

        <div className="flex items-center gap-2 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs font-mono">
          <span className="text-zinc-500 px-2 text-[11px] uppercase tracking-wider">Y-Scale:</span>
          <button
            type="button"
            onClick={() => setYScaleMode('absolute')}
            className={`px-3 py-1.5 rounded-lg transition-colors font-bold ${
              yScaleMode === 'absolute'
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            lb
          </button>
          <button
            type="button"
            onClick={() => setYScaleMode('percent')}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center justify-center font-bold ${
              yScaleMode === 'percent'
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            %
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {intensities.map(intensity => (
          <SingleIntensityChart 
            key={intensity} 
            intensity={intensity} 
            workouts={workouts} 
            userPlan={userPlan} 
            isExpanded={expandedIntensity === intensity}
            onToggleExpand={() => setExpandedIntensity(prev => prev === intensity ? null : intensity)}
            yScaleMode={yScaleMode}
            onToggleYScale={() => setYScaleMode(yScaleMode === 'percent' ? 'absolute' : 'percent')}
          />
        ))}
      </div>
    </div>
  );
}
