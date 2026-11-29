import { useState, useEffect, useCallback } from 'react';

export type YScaleMode = 'absolute' | 'percent';

const STORAGE_KEY = 'hlm_progress_y_scale';
const SYNC_EVENT = 'hlm-progress-scale-change';

export function getStoredYScaleMode(): YScaleMode {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'percent' || val === 'absolute') {
      return val;
    }
  } catch {
    // fallback if localStorage is disabled or throws
  }
  return 'absolute';
}

export function setStoredYScaleMode(mode: YScaleMode) {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: mode }));
  }
}

export function useProgressScaleMode(initialMode?: YScaleMode) {
  const [scaleMode, setLocalScaleMode] = useState<YScaleMode>(() => {
    return initialMode ?? getStoredYScaleMode();
  });

  useEffect(() => {
    const handleSync = (e: Event) => {
      const customEvent = e as CustomEvent<YScaleMode>;
      if (customEvent.detail && (customEvent.detail === 'absolute' || customEvent.detail === 'percent')) {
        setLocalScaleMode(customEvent.detail);
      }
    };

    window.addEventListener(SYNC_EVENT, handleSync);
    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
    };
  }, []);

  const setScaleMode = useCallback((newMode: YScaleMode) => {
    setLocalScaleMode(newMode);
    setStoredYScaleMode(newMode);
  }, []);

  return [scaleMode, setScaleMode] as const;
}
