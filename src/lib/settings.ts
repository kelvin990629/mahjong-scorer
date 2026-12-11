import { useCallback, useEffect, useState } from 'react';
import type { RulesetMode } from '../engine/types';

export type AppLanguage = 'zh' | 'bilingual' | 'en';
export type AppTheme = 'dark' | 'light';
export type GeminiVisionModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
export type P2PRelayStrategy = 'nostr' | 'mqtt';

export interface AppSettings {
  language: AppLanguage;
  theme: AppTheme;
  activeMode: RulesetMode;
  activeHkPresetId: string;
  activeTwPresetId: string;
  geminiApiKey: string;
  geminiModel: GeminiVisionModel;
  geminiProxyUrl: string;
  p2pRelay: P2PRelayStrategy;
  defaultActorName: string;
}

const STORAGE_KEY = 'mahjong_scorer_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'zh',
  theme: 'dark',
  activeMode: 'hk',
  activeHkPresetId: 'hk-classic-8',
  activeTwPresetId: 'tw-hk-30-80',
  geminiApiKey: '',
  geminiModel: 'gemini-4-hydrogen',
  geminiProxyUrl: '',
  p2pRelay: 'nostr',
  defaultActorName: '',
};

const listeners = new Set<(s: AppSettings) => void>();

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...loadSettings(), ...patch };
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  applyThemeToDom(next.theme);
  for (const l of listeners) l(next);
  return next;
}

export function applyThemeToDom(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0B1F17' : '#F3F6F4');
  }
}

export function useAppSettings(): [AppSettings, (patch: Partial<AppSettings>) => void] {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  useEffect(() => {
    applyThemeToDom(settings.theme);
    const handler = (next: AppSettings) => setSettings(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [settings.theme]);

  const update = useCallback((patch: Partial<AppSettings>) => {
    saveSettings(patch);
  }, []);

  return [settings, update];
}
