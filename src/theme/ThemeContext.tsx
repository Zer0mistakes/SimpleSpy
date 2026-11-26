import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { renderEyeIconDataUrl } from './iconRenderer';
import {
  DEFAULT_THEME,
  getThemeById,
  hexToRgbTriplet,
  THEMES,
  type ThemeColors,
  type ThemeDef,
  type ThemeId,
} from './themes';

export interface UiPrefs {
  bootAnimation: boolean;
  background: 'none' | 'grid' | 'matrix';
  crt: boolean;
  blur: boolean;
}

const DEFAULT_PREFS: UiPrefs = {
  bootAnimation: true,
  background: 'grid',
  crt: false,
  blur: true,
};

const THEME_STORAGE_KEY = 'simplespy_theme';
const PREFS_STORAGE_KEY = 'simplespy_ui_prefs';

function loadThemeId(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (raw && THEMES.some((t) => t.id === raw)) return raw;
  } catch {
    // ignore
  }
  return DEFAULT_THEME;
}

function loadPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UiPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

interface ThemeContextValue {
  themeId: ThemeId;
  theme: ThemeDef;
  prefs: UiPrefs;
  setTheme: (id: ThemeId) => void;
  cycleTheme: () => void;
  setPrefs: (patch: Partial<UiPrefs>) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function applyThemeCssVars(el: HTMLElement, colors: ThemeColors): void {
  (Object.keys(colors) as Array<keyof ThemeColors>).forEach((key) => {
    el.style.setProperty(`--c-${key}`, hexToRgbTriplet(colors[key]));
  });
}

export function ThemeProvider({
  children,
  onSelectWorkspace,
  onSkipBoot,
}: {
  children: ReactNode;
  onSelectWorkspace?: (index: number) => void;
  onSkipBoot?: () => void;
}) {
  const [themeId, setThemeIdState] = useState<ThemeId>(loadThemeId);
  const [prefs, setPrefsState] = useState<UiPrefs>(loadPrefs);
  const iconTimerRef = useRef<number | null>(null);

  const theme = useMemo(() => getThemeById(themeId), [themeId]);

  const setTheme = useCallback((id: ThemeId) => {
    setThemeIdState(id);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch {
      // ignore
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeIdState((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      const next = THEMES[(idx + 1) % THEMES.length].id;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setPrefs = useCallback((patch: Partial<UiPrefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    applyThemeCssVars(document.documentElement, theme.colors);
    if (iconTimerRef.current) window.clearTimeout(iconTimerRef.current);
    iconTimerRef.current = window.setTimeout(() => {
      const dataUrl = renderEyeIconDataUrl(theme.colors);
      if (dataUrl && window.api?.window?.setIcon) {
        window.api.window.setIcon(dataUrl).catch(() => {});
      }
    }, 150);
    return () => {
      if (iconTimerRef.current) window.clearTimeout(iconTimerRef.current);
    };
  }, [theme]);

  useEffect(() => {
    window.__setTheme = (id: string) => {
      if (THEMES.some((t) => t.id === id)) setTheme(id as ThemeId);
    };
    if (onSkipBoot) {
      window.__skipBoot = onSkipBoot;
    }
    return () => {
      delete window.__setTheme;
      delete window.__skipBoot;
    };
  }, [setTheme, onSkipBoot]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        cycleTheme();
        return;
      }
      if (e.ctrlKey && !e.shiftKey && !e.altKey && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        e.preventDefault();
        onSelectWorkspace?.(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [cycleTheme, onSelectWorkspace]);

  const value = useMemo<ThemeContextValue>(
    () => ({ themeId, theme, prefs, setTheme, cycleTheme, setPrefs }),
    [themeId, theme, prefs, setTheme, cycleTheme, setPrefs]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
