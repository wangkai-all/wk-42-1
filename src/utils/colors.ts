import type { EntryType, AlertSeverity } from '@/types/trace';

export const PHASE_COLORS = {
  queue: '#64748b',
  dns: '#f59e0b',
  tcp: '#3b82f6',
  tls: '#8b5cf6',
  ttfb: '#ef4444',
  download: '#10b981',
};

export const ENTRY_TYPE_COLORS: Record<EntryType, string> = {
  navigation: '#38bdf8',
  script: '#a78bfa',
  stylesheet: '#f472b6',
  image: '#34d399',
  font: '#fbbf24',
  xhr: '#f87171',
  fetch: '#fb923c',
  other: '#94a3b8',
};

export const SEVERITY_COLORS: Record<AlertSeverity, string> = {
  info: '#3b82f6',
  warning: '#f59e0b',
  error: '#ef4444',
};

export const THEME = {
  dark: {
    background: '#0f172a',
    surface: '#1e293b',
    surfaceHover: '#334155',
    border: '#334155',
    text: '#e2e8f0',
    textMuted: '#94a3b8',
    textDim: '#64748b',
    primary: '#38bdf8',
    critical: '#a78bfa',
    grid: '#1e293b',
    gridLine: '#334155',
  },
  light: {
    background: '#f8fafc',
    surface: '#ffffff',
    surfaceHover: '#f1f5f9',
    border: '#e2e8f0',
    text: '#1e293b',
    textMuted: '#64748b',
    textDim: '#94a3b8',
    primary: '#0ea5e9',
    critical: '#8b5cf6',
    grid: '#ffffff',
    gridLine: '#e2e8f0',
  },
};

export function rgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}
