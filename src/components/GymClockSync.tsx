/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Clock, Check, X, RotateCcw, Edit3 } from 'lucide-react';
import {
  GymClockConfig,
  computeGymClockOffsetMs,
  getGymClockTimestamp,
  formatWallClockTime,
  formatOffsetDelta,
} from '../lib/workoutUtils';

interface GymClockSyncProps {
  config: GymClockConfig | null;
  onChange: (config: GymClockConfig | null) => void;
}

export const GymClockSync: React.FC<GymClockSyncProps> = ({ config, onChange }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [use24Hour, setUse24Hour] = useState<boolean>(config?.use24Hour ?? false);
  const [hoursInput, setHoursInput] = useState<string>('');
  const [minutesInput, setMinutesInput] = useState<string>('');
  const [secondsInput, setSecondsInput] = useState<string>('00');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live tick to keep displayed gym/phone clock accurate
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Keep format toggle synced if config is updated externally (e.g., from RestTimerModal)
  useEffect(() => {
    if (config) {
      setUse24Hour(config.use24Hour);
    }
  }, [config]);

  const populateInputsFromTimestamp = (ts: number, mode24: boolean) => {
    const d = new Date(ts);
    const hrs = mode24 ? d.getHours() : (d.getHours() % 12 || 12);
    setHoursInput(mode24 ? hrs.toString().padStart(2, '0') : String(hrs));
    setMinutesInput(d.getMinutes().toString().padStart(2, '0'));
    setSecondsInput(d.getSeconds().toString().padStart(2, '0'));
    setErrorMsg(null);
  };

  const handleOpenEditor = () => {
    const mode24 = config?.use24Hour ?? use24Hour;
    const baseTs = config ? getGymClockTimestamp(Date.now(), config.offsetMs) : Date.now();
    setUse24Hour(mode24);
    populateInputsFromTimestamp(baseTs, mode24);
    setIsEditing(true);
  };

  const handleToggle24Hour = (next24: boolean) => {
    if (next24 === use24Hour) return;
    setUse24Hour(next24);
    const parsedH = parseInt(hoursInput, 10);
    if (!isNaN(parsedH)) {
      if (next24) {
        // Convert 12h input to 24h using current phone AM/PM context
        const isPm = new Date().getHours() >= 12;
        const h12 = ((parsedH % 12) + 12) % 12;
        const h24 = isPm ? h12 + 12 : h12;
        setHoursInput(h24.toString().padStart(2, '0'));
      } else {
        const h12 = parsedH % 12 || 12;
        setHoursInput(String(h12));
      }
    }
    setErrorMsg(null);
  };

  const parseInputs = (): { h: number; m: number; s: number } | null => {
    const h = parseInt(hoursInput.trim(), 10);
    const m = parseInt(minutesInput.trim(), 10);
    const sRaw = secondsInput.trim();
    const s = sRaw === '' ? 0 : parseInt(sRaw, 10);

    const minH = use24Hour ? 0 : 1;
    const maxH = use24Hour ? 23 : 12;

    if (isNaN(h) || h < minH || h > maxH) {
      setErrorMsg(`Hours must be ${minH}–${maxH}`);
      return null;
    }
    if (isNaN(m) || m < 0 || m > 59) {
      setErrorMsg('Minutes must be 00–59');
      return null;
    }
    if (isNaN(s) || s < 0 || s > 59) {
      setErrorMsg('Seconds must be 00–59');
      return null;
    }
    return { h, m, s };
  };

  const handleSync = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseInputs();
    if (!parsed) return;

    const syncNow = Date.now();
    const offsetMs = computeGymClockOffsetMs(parsed.h, parsed.m, parsed.s, use24Hour, syncNow);
    onChange({
      offsetMs,
      use24Hour,
      syncedAt: syncNow,
    });
    setIsEditing(false);
    setErrorMsg(null);
  };

  const handleClear = () => {
    onChange(null);
    setIsEditing(false);
    setErrorMsg(null);
  };

  const handleNudgeMinutes = (deltaMinutes: number) => {
    const currentH = parseInt(hoursInput, 10);
    const currentM = parseInt(minutesInput, 10);
    if (isNaN(currentH) || isNaN(currentM)) return;

    const totalMins = (use24Hour ? currentH : (currentH % 12)) * 60 + currentM + deltaMinutes;
    const cycle = use24Hour ? 24 * 60 : 12 * 60;
    const wrapped = ((totalMins % cycle) + cycle) % cycle;
    const nextH = Math.floor(wrapped / 60);
    const nextM = wrapped % 60;

    setHoursInput(use24Hour ? nextH.toString().padStart(2, '0') : String(nextH === 0 ? 12 : nextH));
    setMinutesInput(nextM.toString().padStart(2, '0'));
    setErrorMsg(null);
  };

  // Compute live preview offset while editing
  const previewOffsetMs = (() => {
    if (!isEditing) return null;
    const h = parseInt(hoursInput.trim(), 10);
    const m = parseInt(minutesInput.trim(), 10);
    const s = secondsInput.trim() === '' ? 0 : parseInt(secondsInput.trim(), 10);
    const minH = use24Hour ? 0 : 1;
    const maxH = use24Hour ? 23 : 12;
    if (isNaN(h) || h < minH || h > maxH || isNaN(m) || m < 0 || m > 59 || isNaN(s) || s < 0 || s > 59) {
      return null;
    }
    return computeGymClockOffsetMs(h, m, s, use24Hour, nowMs);
  })();

  const liveGymTimeStr = config
    ? formatWallClockTime(getGymClockTimestamp(nowMs, config.offsetMs), config.use24Hour, true)
    : formatWallClockTime(nowMs, use24Hour, true);

  return (
    <div className="bg-zinc-950/70 border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 shadow-lg mb-4 backdrop-blur-sm transition-all">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Left: Status & Live Clock Readout */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`p-2 rounded-xl border flex-shrink-0 ${
              config
                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            <Clock className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider text-white">
                Gym Wall Clock
              </span>
              {config ? (
                <>
                  <span className="font-mono text-sm sm:text-base font-black text-cyan-300 tracking-tight">
                    {liveGymTimeStr}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                    {formatOffsetDelta(config.offsetMs)} vs phone
                  </span>
                </>
              ) : (
                <span className="text-[10px] font-mono text-zinc-500">
                  Phone: <span className="text-zinc-300">{liveGymTimeStr}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-zinc-500 font-mono mt-0.5">
              {config
                ? 'Rest timer shows expected next-set time on your gym wall clock'
                : 'Enter your gym wall clock time to show exact next-set end time on the wall clock'}
            </p>
          </div>
        </div>

        {/* Right: Action Buttons */}
        {!isEditing && (
          <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-center">
            {config ? (
              <>
                <button
                  type="button"
                  onClick={handleOpenEditor}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors active:scale-95"
                >
                  <Edit3 className="w-3 h-3 text-cyan-400" />
                  Adjust
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors active:scale-95"
                  title="Reset to phone clock"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleOpenEditor}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-orange-500/15 hover:bg-orange-500 text-orange-400 hover:text-white border border-orange-500/30 hover:border-orange-500 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95"
              >
                <Clock className="w-3.5 h-3.5" />
                Set Gym Clock
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inline Editor */}
      {isEditing && (
        <form
          onSubmit={handleSync}
          className="mt-3.5 pt-3.5 border-t border-zinc-800/80 flex flex-col gap-3"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Time Inputs: HH : MM : SS */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1.5 focus-within:border-cyan-400 transition-colors">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={hoursInput}
                  onChange={(e) => {
                    setHoursInput(e.target.value.replace(/\D/g, '').slice(0, 2));
                    setErrorMsg(null);
                  }}
                  placeholder={use24Hour ? 'HH' : 'H'}
                  aria-label="Gym clock hours"
                  className="w-9 bg-transparent text-center font-mono text-base font-black text-white outline-none"
                />
                <span className="text-zinc-500 font-mono font-black">:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={minutesInput}
                  onChange={(e) => {
                    setMinutesInput(e.target.value.replace(/\D/g, '').slice(0, 2));
                    setErrorMsg(null);
                  }}
                  placeholder="MM"
                  aria-label="Gym clock minutes"
                  className="w-9 bg-transparent text-center font-mono text-base font-black text-white outline-none"
                />
                <span className="text-zinc-500 font-mono font-black">:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={secondsInput}
                  onChange={(e) => {
                    setSecondsInput(e.target.value.replace(/\D/g, '').slice(0, 2));
                    setErrorMsg(null);
                  }}
                  placeholder="00"
                  aria-label="Gym clock seconds"
                  className="w-9 bg-transparent text-center font-mono text-base font-black text-cyan-300 outline-none"
                />
              </div>

              {/* Quick minute & :00 buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleNudgeMinutes(-1)}
                  className="px-2 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-lg text-[10px] font-mono font-bold transition-colors active:scale-95"
                  title="Subtract 1 minute"
                >
                  -1m
                </button>
                <button
                  type="button"
                  onClick={() => handleNudgeMinutes(1)}
                  className="px-2 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-lg text-[10px] font-mono font-bold transition-colors active:scale-95"
                  title="Add 1 minute"
                >
                  +1m
                </button>
                <button
                  type="button"
                  onClick={() => setSecondsInput('00')}
                  className="px-2 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-cyan-400 rounded-lg text-[10px] font-mono font-bold transition-colors active:scale-95"
                  title="Zero out seconds — tap Sync right when wall clock hits the minute"
                >
                  :00
                </button>
              </div>

              {/* 12h / 24h Format Toggle */}
              <div className="flex bg-zinc-900 p-0.5 rounded-lg border border-zinc-800 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => handleToggle24Hour(false)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    !use24Hour
                      ? 'bg-zinc-700 text-white font-bold'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  12h
                </button>
                <button
                  type="button"
                  onClick={() => handleToggle24Hour(true)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    use24Hour
                      ? 'bg-zinc-700 text-white font-bold'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  24h
                </button>
              </div>
            </div>

            {/* Submit & Cancel */}
            <div className="flex items-center gap-2 self-end md:self-center">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-lg shadow-orange-500/20 transition-colors active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
                Sync Now
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setErrorMsg(null);
                }}
                className="p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl transition-colors"
                title="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
            {errorMsg ? (
              <span className="text-red-400 font-bold">{errorMsg}</span>
            ) : (
              <span className="text-zinc-500">
                Tip: Enter the wall clock time and tap <span className="text-zinc-300">Sync Now</span> when it matches.
              </span>
            )}
            {previewOffsetMs !== null && !errorMsg && (
              <span className="text-cyan-400 font-bold">
                Offset: {formatOffsetDelta(previewOffsetMs)} vs phone ({formatWallClockTime(nowMs, use24Hour, true)})
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
