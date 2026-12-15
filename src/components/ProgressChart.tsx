import React, { useState, useMemo } from 'react';
import { Workout } from '../types';
import { getOrderedExerciseNames, isGoalAchieved, isBWTarget, getWorkoutTotalReps, getWorkoutPlotValue, filterLast60DaysWorkouts, isRestPauseWorkout, formatRestPauseReps } from '../lib/workoutUtils';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { TrendingUp, Maximize2, Minimize2, ChevronDown, ChevronUp } from 'lucide-react';
import { CustomProgressTooltip } from './progressChart/ProgressTooltip';
import { useProgressScaleMode, YScaleMode } from './progressChart/useProgressScaleMode';

export { useProgressScaleMode, type YScaleMode };

const SingleExerciseChartComponent: React.FC<{
  exerciseName: string;
  workouts: Workout[];
  userPlan?: any;
  isInactive?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  embedded?: boolean;
}> = ({ 
  exerciseName, 
  workouts, 
  userPlan, 
  isInactive = false, 
  isExpanded: controlledExpanded, 
  onToggleExpand: controlledToggleExpand,
  embedded = false,
}) => {
  const [internalExpanded, setInternalExpanded] = useState<boolean>(false);
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;
  const onToggleExpand = controlledToggleExpand || (() => setInternalExpanded(prev => !prev));

  const [yScaleMode, setYScaleMode] = useProgressScaleMode();
  const [hoveredIntensity, setHoveredIntensity] = useState<string | null>(null);
  const [mouseYRatio, setMouseYRatio] = useState<number>(0.5);

  const isExerciseBW = useMemo(() => {
    return isBWTarget(exerciseName, undefined, userPlan) || 
      workouts.some(w => w.exerciseName === exerciseName && w.isBW);
  }, [exerciseName, userPlan, workouts]);

  const rawChartData = useMemo(() => {
    const dataByDate = new Map<string, any>();
    const recentWorkouts = filterLast60DaysWorkouts(workouts);
    
    const exerciseWorkouts = recentWorkouts
      .filter(w => w.exerciseName === exerciseName && w.date)
      .sort((a, b) => a.date - b.date);

    exerciseWorkouts.forEach(w => {
      const dateObj = new Date(w.date);
      const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      if (!dataByDate.has(dateStr)) {
        dataByDate.set(dateStr, {
          date: dateStr,
          timestamp: w.date,
        });
      }
      const isBw = isBWTarget(w.exerciseName, w.intensity, userPlan, w);
      const isRP = isRestPauseWorkout(w);
      const totalReps = getWorkoutTotalReps(w);
      const plotVal = getWorkoutPlotValue(w, userPlan);

      const setsArr: (number | string)[] = [];
      if (!isRP) {
        const planSets = Number(userPlan?.[w.intensity]?.[w.exerciseName]?.sets ?? w.targetSets) || 2;
        for (let i = 1; ; i++) {
          const val = w[`set${i}`];
          if (val !== undefined && val !== null && val !== '') {
            if (Number(val) > 0 || i <= planSets) {
              setsArr.push(val);
            }
          } else if (i <= planSets) {
            continue;
          } else {
            const hasHigher = Object.keys(w).some(k => {
              const match = k.match(/^set(\d+)$/);
              return match && Number(match[1]) > i && w[k] !== undefined && w[k] !== null && w[k] !== '';
            });
            if (!hasHigher) break;
          }
        }
      }

      const entry = dataByDate.get(dateStr);
      entry[w.intensity] = plotVal;
      entry[`${w.intensity}_raw`] = plotVal;
      entry[`${w.intensity}_rpe`] = w.rpe;
      entry[`${w.intensity}_ga`] = w.goalAchieved ?? isGoalAchieved(w, userPlan);
      entry[`${w.intensity}_isBW`] = isBw;
      entry[`${w.intensity}_isRP`] = isRP;
      entry[`${w.intensity}_reps`] = totalReps;
      entry[`${w.intensity}_sets`] = isRP ? formatRestPauseReps(w) : setsArr.join(' / ');
    });

    return Array.from(dataByDate.values()).sort((a, b) => a.timestamp - b.timestamp);
  }, [workouts, exerciseName, userPlan]);

  // Determine the largest value in this exercise's history across all intensities
  const maxPlotValue = useMemo(() => {
    let max = 0;
    rawChartData.forEach(d => {
      (['Heavy', 'Light', 'Medium'] as const).forEach(int => {
        const val = Number(d[int]);
        if (!isNaN(val) && val > max) {
          max = val;
        }
      });
    });
    return max;
  }, [rawChartData]);

  // If in percent scaling mode, normalize points so largest value is 100% and rest are % of 100
  const chartData = useMemo(() => {
    if (yScaleMode !== 'percent' || maxPlotValue <= 0) {
      return rawChartData;
    }

    return rawChartData.map(d => {
      const scaledEntry: any = { ...d };
      (['Heavy', 'Light', 'Medium'] as const).forEach(int => {
        if (d[int] !== undefined && d[int] !== null) {
          const rawVal = Number(d[int]);
          if (!isNaN(rawVal)) {
            const pct = Number(((rawVal / maxPlotValue) * 100).toFixed(1));
            scaledEntry[int] = pct;
            scaledEntry[`${int}_pct`] = pct;
            scaledEntry[`${int}_raw`] = rawVal;
          }
        }
      });
      return scaledEntry;
    });
  }, [rawChartData, yScaleMode, maxPlotValue]);

  const availableIntensities = useMemo(() => {
    const intensities = new Set<string>();
    chartData.forEach(d => {
      if (d.Heavy !== undefined) intensities.add('Heavy');
      if (d.Light !== undefined) intensities.add('Light');
      if (d.Medium !== undefined) intensities.add('Medium');
    });
    return intensities;
  }, [chartData]);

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
          onMouseEnter={() => setHoveredIntensity(dataKey)}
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
        onMouseEnter={() => setHoveredIntensity(dataKey)}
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
          onMouseEnter={() => setHoveredIntensity(dataKey)}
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
        onMouseEnter={() => setHoveredIntensity(dataKey)}
        style={{ cursor: 'pointer' }}
      />
    );
  };

  const isArchivedOrInactive = isInactive || !!userPlan?.exerciseMetadata?.[exerciseName]?.isInactive;

  const chartHeightClass = embedded
    ? (isExpanded ? 'h-[320px]' : 'h-[200px]')
    : (isExpanded ? 'h-[360px]' : 'h-[260px]');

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
    <div className={`transition-all duration-300 ${
      embedded 
        ? 'bg-zinc-900/40 border border-zinc-800/60 rounded-xl p-3 sm:p-4 flex flex-col justify-between shadow-inner w-full'
        : `border rounded-2xl p-4 sm:p-6 flex flex-col justify-between shadow-lg ${
            isArchivedOrInactive ? 'bg-zinc-950/40 border-zinc-800/60' : 'bg-zinc-950/60 border-zinc-800/80'
          } ${
            isExpanded ? 'lg:col-span-2 border-orange-500/40 ring-1 ring-orange-500/20' : 'lg:col-span-1'
          }`
    }`}>
      <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2">
          {embedded ? (
            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300 tracking-tight">
              <TrendingUp className="w-3.5 h-3.5 text-orange-500" />
              <span>Progression Chart</span>
            </div>
          ) : (
            <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isArchivedOrInactive ? 'bg-amber-500' : 'bg-orange-500'}`}></span>
              {exerciseName}
            </h3>
          )}
          {isArchivedOrInactive && (
            <span className="text-[10px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full">
              Inactive
            </span>
          )}
          {isExerciseBW && (
            <span className="text-[10px] font-mono font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20 px-2 py-0.5 rounded-full">
              BW (Reps)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Alternate Y Scaling Option: Absolute (Lbs/Reps) vs % of 100 */}
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-0.5 text-[10px] font-mono select-none">
            <button
              type="button"
              onClick={() => setYScaleMode('absolute')}
              className={`px-2 py-0.5 rounded transition-all ${
                yScaleMode === 'absolute'
                  ? 'bg-zinc-800 text-white font-bold shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title={`Scale Y-axis with absolute values (${isExerciseBW ? 'reps' : 'lbs'})`}
            >
              lb
            </button>
            <button
              type="button"
              onClick={() => setYScaleMode('percent')}
              className={`px-2 py-0.5 rounded transition-all flex items-center justify-center ${
                yScaleMode === 'percent'
                  ? 'bg-orange-500/20 text-orange-400 border border-orange-500/40 font-bold shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title="Scale Y-axis where largest value is 100% and rest of points are % of 100"
            >
              %
            </button>
          </div>

          <button
            onClick={onToggleExpand}
            className={`p-1.5 text-zinc-400 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-mono font-medium ${
              embedded ? '' : 'hidden lg:flex'
            }`}
            title={isExpanded ? (embedded ? "Collapse chart height" : "Collapse to grid") : (embedded ? "Expand chart height" : "Expand to full width")}
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-orange-400" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{embedded ? 'Expand' : 'Full Width'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div 
        className={`${chartHeightClass} w-full transition-all duration-300`}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.height > 0) {
            const y = e.clientY - rect.top;
            const ratio = Math.max(0, Math.min(1, 1 - (y / rect.height)));
            setMouseYRatio(ratio);
          }
        }}
        onMouseLeave={() => {
          setHoveredIntensity(null);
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
                  <CustomProgressTooltip 
                    hoveredIntensity={hoveredIntensity} 
                    mouseYRatio={mouseYRatio} 
                    yScaleMode={yScaleMode}
                  />
                }
                shared={false}
                wrapperStyle={{ zIndex: 1000 }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
              {availableIntensities.has('Heavy') && (
                <Line 
                  type="monotone" 
                  dataKey="Heavy" 
                  stroke="#ef4444" 
                  strokeWidth={2.5}
                  connectNulls
                  isAnimationActive={false}
                  dot={<CustomDot />}
                  activeDot={{ 
                    r: 5, 
                    stroke: '#ef4444', 
                    strokeWidth: 2, 
                    fill: '#18181b',
                    onMouseEnter: () => setHoveredIntensity('Heavy')
                  }}
                  onMouseEnter={() => setHoveredIntensity('Heavy')}
                />
              )}
              {availableIntensities.has('Light') && (
                <Line 
                  type="monotone" 
                  dataKey="Light" 
                  stroke="#3b82f6" 
                  strokeWidth={2.5}
                  connectNulls
                  isAnimationActive={false}
                  dot={<CustomDot />}
                  activeDot={<CustomActiveDot />}
                  onMouseEnter={() => setHoveredIntensity('Light')}
                />
              )}
              {availableIntensities.has('Medium') && (
                <Line 
                  type="monotone" 
                  dataKey="Medium" 
                  stroke="#f97316" 
                  strokeWidth={2.5}
                  connectNulls
                  isAnimationActive={false}
                  dot={<CustomDot />}
                  activeDot={{ 
                    r: 5, 
                    stroke: '#f97316', 
                    strokeWidth: 2, 
                    fill: '#18181b',
                    onMouseEnter: () => setHoveredIntensity('Medium')
                  }}
                  onMouseEnter={() => setHoveredIntensity('Medium')}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-zinc-600 font-mono text-xs uppercase tracking-widest bg-zinc-950/20 rounded-lg border border-zinc-900/60">
            No data logged yet
          </div>
        )}
      </div>
    </div>
  );
};

export const SingleExerciseChart = React.memo(SingleExerciseChartComponent);

export function ProgressChart({ workouts, userPlan }: { workouts: Workout[], userPlan?: any }) {
  const [expandedExercise, setExpandedExercise] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState<boolean>(true);
  const [globalScaleMode, setGlobalScaleMode] = useProgressScaleMode();

  const { activeExercises, inactiveExercises } = useMemo(() => {
    const activePlanSet = new Set<string>();
    const inactivePlanSet = new Set<string>();

    if (userPlan) {
      (['Heavy', 'Light', 'Medium'] as const).forEach(int => {
        Object.keys(userPlan[int] || {}).forEach(ex => {
          if (userPlan.exerciseMetadata?.[ex]?.isInactive) {
            inactivePlanSet.add(ex);
          } else {
            activePlanSet.add(ex);
          }
        });
      });

      if (userPlan.exerciseMetadata) {
        Object.keys(userPlan.exerciseMetadata).forEach(ex => {
          if (userPlan.exerciseMetadata[ex]?.isInactive) {
            inactivePlanSet.add(ex);
            activePlanSet.delete(ex);
          }
        });
      }
    }

    const historyExercises = workouts.map(w => w.exerciseName);
    const uniqueHistory = Array.from(new Set(historyExercises));

    uniqueHistory.forEach(ex => {
      if (!activePlanSet.has(ex)) {
        inactivePlanSet.add(ex);
      }
    });

    const orderedActive = getOrderedExerciseNames(
      userPlan?.exerciseOrder,
      Array.from(activePlanSet)
    ).filter(ex => activePlanSet.has(ex));

    const orderedInactiveFromPlan = getOrderedExerciseNames(
      userPlan?.exerciseOrder,
      Array.from(inactivePlanSet)
    ).filter(ex => inactivePlanSet.has(ex));

    const remainingInactive = Array.from(inactivePlanSet)
      .filter(ex => !orderedInactiveFromPlan.includes(ex))
      .sort();

    const orderedInactive = [...orderedInactiveFromPlan, ...remainingInactive];

    return {
      activeExercises: orderedActive,
      inactiveExercises: orderedInactive,
    };
  }, [workouts, userPlan]);

  const totalCount = activeExercises.length + inactiveExercises.length;
  if (totalCount === 0 && workouts.length === 0 && (!userPlan || Object.keys(userPlan).length === 0)) {
    return null;
  }

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-6 sm:p-8 shadow-xl mt-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-3">
          <TrendingUp className="w-5 h-5 text-orange-500" />
          PROGRESSION TRACKER
        </h2>

        {/* Global scale mode switcher for progression tracker */}
        <div className="flex items-center gap-2 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs font-mono">
          <span className="text-zinc-500 px-2 text-[11px] uppercase tracking-wider">Y-Scale:</span>
          <button
            type="button"
            onClick={() => setGlobalScaleMode('absolute')}
            className={`px-3 py-1.5 rounded-lg transition-colors font-bold ${
              globalScaleMode === 'absolute'
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            lb
          </button>
          <button
            type="button"
            onClick={() => setGlobalScaleMode('percent')}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center justify-center font-bold ${
              globalScaleMode === 'percent'
                ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30 shadow'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            %
          </button>
        </div>
      </div>

      {activeExercises.length === 0 && inactiveExercises.length === 0 ? (
        <div className="p-8 text-center text-zinc-500 font-mono text-sm uppercase tracking-widest">
          No exercises available
        </div>
      ) : (
        <>
          {activeExercises.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {activeExercises.map(exerciseName => (
                <SingleExerciseChart 
                  key={exerciseName} 
                  exerciseName={exerciseName} 
                  workouts={workouts} 
                  userPlan={userPlan}
                  isInactive={false}
                  isExpanded={expandedExercise === exerciseName}
                  onToggleExpand={() => setExpandedExercise(prev => prev === exerciseName ? null : exerciseName)}
                />
              ))}
            </div>
          ) : (
            <div className="p-6 text-center text-zinc-500 font-mono text-xs uppercase tracking-widest bg-zinc-950/40 border border-zinc-800/80 rounded-2xl">
              No active exercises in current plan
            </div>
          )}

          {inactiveExercises.length > 0 && (
            <div className="mt-10 pt-8 border-t border-zinc-800/80">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <h3 className="text-xs sm:text-sm font-black text-zinc-300 uppercase tracking-widest flex items-center gap-2">
                    <span>Inactive Exercises</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      {inactiveExercises.length}
                    </span>
                  </h3>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                  <span className="text-[11px] text-zinc-500 font-mono">
                    Past performance charts for paused movements
                  </span>
                  <button
                    onClick={() => setShowInactive(prev => !prev)}
                    className="flex items-center gap-1.5 px-3 py-1 bg-zinc-800/70 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-700/60 rounded-lg text-xs font-mono transition-colors"
                  >
                    {showInactive ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>Show ({inactiveExercises.length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {showInactive && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {inactiveExercises.map(exerciseName => (
                    <SingleExerciseChart 
                      key={exerciseName} 
                      exerciseName={exerciseName} 
                      workouts={workouts} 
                      userPlan={userPlan}
                      isInactive={true}
                      isExpanded={expandedExercise === exerciseName}
                      onToggleExpand={() => setExpandedExercise(prev => prev === exerciseName ? null : exerciseName)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
