import React, { useState, useEffect, useRef } from 'react';
import { Intensity } from '../types';
import { X, Play, Pause, RotateCcw, Timer, CheckCircle2, Clock, Check } from 'lucide-react';
import {
  GymClockConfig,
  getGymClockTimestamp,
  formatWallClockTime,
  formatOffsetDelta,
  computeGymClockOffsetMs,
} from '../lib/workoutUtils';

interface RestTimerModalProps {
  isOpen: boolean;
  onClose: () => void;
  restSeconds: number;
  exerciseName: string;
  intensity: Intensity;
  timerMode?: 'standard' | 'rest-pause';
  timerLabel?: string;
  triggerKey?: number;
  gymClockConfig?: GymClockConfig | null;
  onUpdateGymClock?: (config: GymClockConfig | null) => void;
}

export const RestTimerModal: React.FC<RestTimerModalProps> = ({
  isOpen,
  onClose,
  restSeconds,
  exerciseName,
  intensity,
  timerMode = 'standard',
  timerLabel,
  triggerKey = 0,
  gymClockConfig,
  onUpdateGymClock,
}) => {
  const [timeLeft, setTimeLeft] = useState(restSeconds);
  const [isRunning, setIsRunning] = useState(true);
  const [hasFinished, setHasFinished] = useState(false);
  const [targetEndMs, setTargetEndMs] = useState<number>(() => Date.now() + restSeconds * 1000);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showQuickSync, setShowQuickSync] = useState(false);
  const [quickHours, setQuickHours] = useState('');
  const [quickMinutes, setQuickMinutes] = useState('');
  const [quickSeconds, setQuickSeconds] = useState('00');
  const [quickUse24Hour, setQuickUse24Hour] = useState(gymClockConfig?.use24Hour ?? false);
  
  // Store target end timestamp (Date.now() + remainingMs) to prevent background throttling drift
  const endTimeRef = useRef<number>(Date.now() + restSeconds * 1000);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Sound generator using Web Audio API
  const playBeep = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const audioCtx = new AudioContextClass();
      
      // Play 2 quick soft notification tones
      const playTone = (freq: number, startTime: number, duration: number) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.2, startTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration);
      };

      playTone(880, audioCtx.currentTime, 0.2); // A5
      playTone(1174.66, audioCtx.currentTime + 0.25, 0.4); // D6
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  };

  // Function to sync remaining time based on actual system clock delta
  const syncTimeLeft = () => {
    if (!isRunning) return;
    const now = Date.now();
    const remainingSeconds = Math.max(0, Math.ceil((endTimeRef.current - now) / 1000));
    setTimeLeft(remainingSeconds);
    if (remainingSeconds <= 0) {
      setIsRunning(false);
      setHasFinished(true);
      playBeep();
    }
  };

  // Reset timer state when modal opens or re-triggers
  useEffect(() => {
    if (isOpen) {
      const now = Date.now();
      const nextEnd = now + restSeconds * 1000;
      endTimeRef.current = nextEnd;
      setTargetEndMs(nextEnd);
      setNowMs(now);
      setTimeLeft(restSeconds);
      setIsRunning(true);
      setHasFinished(false);
      setShowQuickSync(false);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [isOpen, restSeconds, timerMode, triggerKey]);

  // Keep live wall clock ticking while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(clockInterval);
  }, [isOpen]);

  // Handle countdown interval & visibility/focus sync
  useEffect(() => {
    if (isOpen && isRunning && !hasFinished) {
      // Immediately calculate current remaining time on start/resume
      syncTimeLeft();

      timerRef.current = setInterval(() => {
        syncTimeLeft();
      }, 250); // Tick frequently to keep UI crisp

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          syncTimeLeft();
        }
      };

      window.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('focus', handleVisibilityChange);

      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
        window.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', handleVisibilityChange);
      };
    }
  }, [isOpen, isRunning, hasFinished]);

  // Auto-dismiss modal after timer completes
  useEffect(() => {
    let dismissTimeout: NodeJS.Timeout | null = null;
    if (isOpen && hasFinished) {
      dismissTimeout = setTimeout(() => {
        onClose();
      }, 1200);
    }
    return () => {
      if (dismissTimeout) clearTimeout(dismissTimeout);
    };
  }, [isOpen, hasFinished, onClose]);

  // Handle ESC key to dismiss modal cleanly without affecting logged data
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAdjustTime = (delta: number) => {
    const newTime = Math.max(0, timeLeft + delta);
    const nextEnd = Date.now() + newTime * 1000;
    endTimeRef.current = nextEnd;
    setTimeLeft(newTime);
    setTargetEndMs(nextEnd);
    if (hasFinished && delta > 0) {
      setHasFinished(false);
      setIsRunning(true);
    }
  };

  const handleReset = () => {
    const nextEnd = Date.now() + restSeconds * 1000;
    endTimeRef.current = nextEnd;
    setTargetEndMs(nextEnd);
    setTimeLeft(restSeconds);
    setIsRunning(true);
    setHasFinished(false);
  };

  const handleTogglePlayPause = () => {
    if (!isRunning) {
      // When resuming from pause, recalculate endTimeRef based on current timeLeft
      const nextEnd = Date.now() + timeLeft * 1000;
      endTimeRef.current = nextEnd;
      setTargetEndMs(nextEnd);
      setIsRunning(true);
    } else {
      setIsRunning(false);
    }
  };

  const handleOpenQuickSync = () => {
    const mode24 = gymClockConfig?.use24Hour ?? quickUse24Hour;
    const baseTs = gymClockConfig ? getGymClockTimestamp(Date.now(), gymClockConfig.offsetMs) : Date.now();
    const d = new Date(baseTs);
    const hrs = mode24 ? d.getHours() : (d.getHours() % 12 || 12);
    setQuickUse24Hour(mode24);
    setQuickHours(mode24 ? hrs.toString().padStart(2, '0') : String(hrs));
    setQuickMinutes(d.getMinutes().toString().padStart(2, '0'));
    setQuickSeconds(d.getSeconds().toString().padStart(2, '0'));
    setShowQuickSync(true);
  };

  const handleApplyQuickSync = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateGymClock) return;
    const h = parseInt(quickHours.trim(), 10);
    const m = parseInt(quickMinutes.trim(), 10);
    const s = quickSeconds.trim() === '' ? 0 : parseInt(quickSeconds.trim(), 10);
    const minH = quickUse24Hour ? 0 : 1;
    const maxH = quickUse24Hour ? 23 : 12;
    if (isNaN(h) || h < minH || h > maxH || isNaN(m) || m < 0 || m > 59 || isNaN(s) || s < 0 || s > 59) {
      return;
    }
    const syncNow = Date.now();
    const offsetMs = computeGymClockOffsetMs(h, m, s, quickUse24Hour, syncNow);
    onUpdateGymClock({
      offsetMs,
      use24Hour: quickUse24Hour,
      syncedAt: syncNow,
    });
    setShowQuickSync(false);
  };

  const effectivePhoneEndMs = isRunning ? targetEndMs : nowMs + timeLeft * 1000;
  const displayUse24Hour = gymClockConfig?.use24Hour ?? false;
  const displayEndTimestampMs = gymClockConfig
    ? getGymClockTimestamp(effectivePhoneEndMs, gymClockConfig.offsetMs)
    : effectivePhoneEndMs;
  const displayNowGymTimestampMs = gymClockConfig
    ? getGymClockTimestamp(nowMs, gymClockConfig.offsetMs)
    : nowMs;

  const isRestPauseMode = timerMode === 'rest-pause';
  const stepSeconds = isRestPauseMode ? 5 : 10;

  const intensityBadgeClass = isRestPauseMode
    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40'
    : intensity === 'Heavy'
      ? 'bg-red-500/10 text-red-500 border-red-500/30'
      : intensity === 'Light'
      ? 'bg-blue-500/10 text-blue-500 border-blue-500/30'
      : 'bg-orange-500/10 text-orange-500 border-orange-500/30';

  const intensityShort = intensity === 'Heavy' ? 'H' : intensity === 'Light' ? 'L' : 'M';

  return (
    <div
      className="fixed inset-0 pointer-events-none z-[9999] flex items-end justify-center p-3 sm:pb-5 animate-in fade-in duration-150"
    >
      <div
        className={`pointer-events-auto bg-slate-800/95 backdrop-blur-md border ring-1 ring-white/10 rounded-2xl p-3.5 sm:p-4 max-w-lg w-full text-center relative shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex flex-col gap-3 ${
          isRestPauseMode ? 'border-cyan-400/50' : 'border-orange-500/40'
        }`}
      >
        {/* Compact Single-Line Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-700/80">
          <div className="flex items-center gap-2 min-w-0 text-left">
            <div
              className={`p-1.5 border rounded-lg flex-shrink-0 ${
                isRestPauseMode
                  ? 'bg-cyan-500/15 border-cyan-400/30 text-cyan-300'
                  : 'bg-orange-500/10 border-orange-500/20 text-orange-400'
              }`}
            >
              <Timer className="w-5 h-5" />
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white truncate" title={exerciseName}>
              {exerciseName}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-sm font-black uppercase border flex-shrink-0 leading-none ${intensityBadgeClass}`}
              title={isRestPauseMode ? 'Doggcrapp Rest-Pause' : intensity}
            >
              {isRestPauseMode ? 'DC RP' : intensityShort}
            </span>
            <span className="text-base font-mono text-slate-300 font-bold flex-shrink-0" title={`Target Rest: ${restSeconds}s`}>
              {restSeconds}s
            </span>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={syncTimeLeft}
              className="p-1.5 text-slate-300 hover:text-orange-400 hover:bg-slate-700 rounded-lg transition-colors"
              title="Sync with System Clock"
            >
              <Clock className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
              title="Dismiss Timer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Side-by-Side Countdown & Gym/Phone End Time */}
        <div className="w-full flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2.5 items-stretch">
            {/* Left: Countdown */}
            <div className="bg-slate-900/80 border border-slate-700/80 rounded-xl px-2.5 py-3 flex flex-col items-center justify-center">
              {hasFinished ? (
                <div className="flex items-center gap-2 text-green-400 animate-bounce">
                  <CheckCircle2 className="w-7 h-7" />
                  <span className="text-xl font-black uppercase tracking-wider">Done!</span>
                </div>
              ) : (
                <>
                  <span className="text-[44px] sm:text-[54px] font-mono font-black text-white tracking-tight leading-none">
                    {formatTime(timeLeft)}
                  </span>
                  <span
                    className={`text-[15px] font-black uppercase tracking-widest mt-1.5 leading-none ${
                      isRunning ? (isRestPauseMode ? 'text-cyan-400' : 'text-orange-400') : 'text-slate-400'
                    }`}
                  >
                    {isRunning ? (isRestPauseMode ? (timerLabel || 'Rest-Pause') : 'Rest') : 'Paused'}
                  </span>
                </>
              )}
            </div>

            {/* Right: Expected Next Set Wall-Clock End Time */}
            <div
              className={`rounded-xl px-2.5 py-3 border flex flex-col items-center justify-center transition-colors ${
                gymClockConfig
                  ? 'bg-cyan-950/60 border-cyan-400/40'
                  : 'bg-slate-900/80 border-slate-700/80'
              }`}
            >
              <div className="flex items-center justify-center gap-1 flex-wrap text-[13px] sm:text-sm font-black uppercase tracking-wider leading-none">
                <Clock className={`w-4 h-4 flex-shrink-0 ${gymClockConfig ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span className={gymClockConfig ? 'text-cyan-300' : 'text-slate-300'}>
                  {gymClockConfig ? 'Gym End' : 'End (Phn)'}
                </span>
                {gymClockConfig && (
                  <span className="font-mono text-cyan-400/90 font-bold">
                    {formatOffsetDelta(gymClockConfig.offsetMs)}
                  </span>
                )}
              </div>

              <div
                className={`text-[32px] sm:text-[40px] font-mono font-black tracking-tight leading-none mt-1.5 ${
                  hasFinished
                    ? 'text-green-400'
                    : gymClockConfig
                    ? isRunning
                      ? 'text-cyan-300'
                      : 'text-cyan-300/60'
                    : isRunning
                    ? 'text-white'
                    : 'text-slate-400'
                }`}
              >
                {formatWallClockTime(displayEndTimestampMs, displayUse24Hour, true)}
              </div>

              <div className="text-[13px] sm:text-sm font-mono text-slate-300 mt-1.5 leading-none flex items-center gap-1">
                {gymClockConfig ? (
                  <>
                    <span>Now {formatWallClockTime(displayNowGymTimestampMs, displayUse24Hour, true)}</span>
                    {!isRunning && !hasFinished && <span className="text-slate-400">(est)</span>}
                  </>
                ) : onUpdateGymClock && !showQuickSync ? (
                  <button
                    type="button"
                    onClick={handleOpenQuickSync}
                    className="text-orange-400 hover:text-orange-300 underline underline-offset-2 font-bold"
                  >
                    Sync gym
                  </button>
                ) : (
                  <span>{!isRunning && !hasFinished ? 'est.' : 'Phone clk'}</span>
                )}
              </div>
            </div>
          </div>

          {/* Inline Quick Gym Clock Sync (only when opened) */}
          {showQuickSync && onUpdateGymClock && (
            <form
              onSubmit={handleApplyQuickSync}
              className="bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1 bg-slate-950/90 border border-slate-700 rounded-lg px-2 py-1 focus-within:border-cyan-400">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={quickHours}
                  onChange={(e) => setQuickHours(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  aria-label="Gym clock hours"
                  className="w-8 bg-transparent text-center font-mono text-base font-black text-white outline-none"
                />
                <span className="text-slate-400 font-mono text-base font-black">:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={quickMinutes}
                  onChange={(e) => setQuickMinutes(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  aria-label="Gym clock minutes"
                  className="w-8 bg-transparent text-center font-mono text-base font-black text-white outline-none"
                />
                <span className="text-slate-400 font-mono text-base font-black">:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={quickSeconds}
                  onChange={(e) => setQuickSeconds(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  aria-label="Gym clock seconds"
                  className="w-8 bg-transparent text-center font-mono text-base font-black text-cyan-300 outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setQuickUse24Hour((v) => !v)}
                className="px-2 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-sm font-mono text-slate-200 hover:text-white"
              >
                {quickUse24Hour ? '24h' : '12h'}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-black uppercase tracking-wider"
                >
                  <Check className="w-4 h-4" />
                  Sync
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickSync(false)}
                  className="p-1.5 text-slate-400 hover:text-white"
                  title="Cancel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Single-Row Timer Controls + Dismiss */}
        <div className="flex items-center justify-center gap-1.5 w-full">
          <button
            onClick={() => handleAdjustTime(-stepSeconds)}
            disabled={timeLeft <= 0}
            className="px-2.5 py-2 bg-slate-900/90 border border-slate-700/90 text-slate-200 rounded-xl hover:text-white hover:border-slate-500 transition-colors disabled:opacity-40 text-xs font-bold font-mono active:scale-95"
            title={`Subtract ${stepSeconds} Seconds`}
          >
            -{stepSeconds}s
          </button>

          <button
            onClick={handleTogglePlayPause}
            disabled={hasFinished}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 shadow-lg active:scale-95 ${
              isRestPauseMode
                ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 shadow-cyan-500/20'
                : 'bg-orange-500 text-white hover:bg-orange-600 shadow-orange-500/20'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> Play
              </>
            )}
          </button>

          <button
            onClick={() => handleAdjustTime(stepSeconds)}
            className="px-2.5 py-2 bg-slate-900/90 border border-slate-700/90 text-slate-200 rounded-xl hover:text-white hover:border-slate-500 transition-colors text-xs font-bold font-mono active:scale-95"
            title={`Add ${stepSeconds} Seconds`}
          >
            +{stepSeconds}s
          </button>

          <button
            onClick={handleReset}
            className="p-2 bg-slate-900/90 border border-slate-700/90 text-slate-300 rounded-xl hover:text-white hover:border-slate-500 transition-colors active:scale-95"
            title="Reset Timer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClose}
            className="px-2.5 py-2 bg-slate-900/90 border border-slate-700/90 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] font-black uppercase tracking-wider rounded-xl transition-colors active:scale-95"
            title="Dismiss Timer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
