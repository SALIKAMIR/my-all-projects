import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type MotionPreference = 'full' | 'subtle' | 'off';

export const MOTION_STORAGE_KEY = 'essenziot.motion-preference';

type MotionState = {
  preference: MotionPreference;
  followingSystem: boolean;
};

type MotionContextValue = MotionState & {
  /** Current operating-system preference, independent of the app override. */
  systemReducedMotion: boolean;
  setPreference: (preference: MotionPreference) => void;
  resetToSystem: () => void;
};

const MotionContext = createContext<MotionContextValue | null>(null);

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function systemReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.(REDUCED_MOTION_QUERY).matches);
}

function preferenceFromSystem(): MotionPreference {
  return systemReducedMotion() ? 'off' : 'full';
}

function isMotionPreference(value: string | null): value is MotionPreference {
  return value === 'full' || value === 'subtle' || value === 'off';
}

function readStoredPreference(): MotionPreference | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(MOTION_STORAGE_KEY);
    return isMotionPreference(value) ? value : null;
  } catch {
    return null;
  }
}

function applyMotionPreference(preference: MotionPreference) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = preference;
}

function initialMotionState(): MotionState {
  const stored = readStoredPreference();
  const state: MotionState = {
    preference: stored ?? preferenceFromSystem(),
    followingSystem: stored === null,
  };
  applyMotionPreference(state.preference);
  return state;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<MotionState>(initialMotionState);
  const [systemReduced, setSystemReduced] = useState(systemReducedMotion);

  useEffect(() => {
    const query = window.matchMedia?.(REDUCED_MOTION_QUERY);
    if (!query) return;

    const onSystemChange = () => {
      const reduced = query.matches;
      setSystemReduced(reduced);
      setState((current) =>
        current.followingSystem
          ? { preference: reduced ? 'off' : 'full', followingSystem: true }
          : current,
      );
    };

    query.addEventListener?.('change', onSystemChange);
    return () => query.removeEventListener?.('change', onSystemChange);
  }, []);

  useEffect(() => {
    applyMotionPreference(state.preference);
  }, [state.preference]);

  const setPreference = useCallback((preference: MotionPreference) => {
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, preference);
    } catch {
      // A blocked storage API must not stop the preference applying this session.
    }
    setState({ preference, followingSystem: false });
  }, []);

  const resetToSystem = useCallback(() => {
    try {
      window.localStorage.removeItem(MOTION_STORAGE_KEY);
    } catch {
      // The system preference still applies for this session.
    }
    setSystemReduced(systemReducedMotion());
    setState({ preference: preferenceFromSystem(), followingSystem: true });
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      systemReducedMotion: systemReduced,
      setPreference,
      resetToSystem,
    }),
    [state, systemReduced, setPreference, resetToSystem],
  );

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

export function useMotion() {
  const context = useContext(MotionContext);
  if (!context) throw new Error('useMotion must be used inside MotionProvider');
  return context;
}
