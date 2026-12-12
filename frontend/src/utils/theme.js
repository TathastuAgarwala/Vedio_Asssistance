export const THEME_PRESETS = [
  { color: '#5AF0B3', name: 'Mint Emerald' },
  { color: '#A3E635', name: 'Cyber Lime' },
  { color: '#2DD4BF', name: 'Teal Pulse' },
  { color: '#38BDF8', name: 'Cobalt Ice' },
  { color: '#A78BFA', name: 'Electric Violet' },
  { color: '#F59E0B', name: 'Holocron Gold' },
  { color: '#FB7185', name: 'Crimson Core' },
  { color: '#F8FAFC', name: 'Pure Pearl' },
];

function parseHex(hex) {
  let clean = (hex || '#5AF0B3').replace('#', '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function hexToRgba(hex, alpha) {
  const c = parseHex(hex);
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

function mixDark(baseRgb, accentRgb, weight) {
  const r = Math.round(baseRgb[0] * (1 - weight) + accentRgb.r * weight);
  const g = Math.round(baseRgb[1] * (1 - weight) + accentRgb.g * weight);
  const b = Math.round(baseRgb[2] * (1 - weight) + accentRgb.b * weight);
  return `rgb(${r}, ${g}, ${b})`;
}

function getContrastInk(rgb) {
  const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return lum > 0.55 ? '#07100C' : '#FFFFFF';
}

export function applyThemeColor(hex) {
  const root = document.documentElement;
  const upper = hex.toUpperCase();
  const rgb = parseHex(upper);

  root.style.setProperty('--cube-color', upper);
  root.style.setProperty('--cube-color-soft', hexToRgba(upper, 0.22));
  root.style.setProperty('--cube-color-glow', hexToRgba(upper, 0.45));

  root.style.setProperty('--theme-accent', upper);
  root.style.setProperty('--theme-on-accent', getContrastInk(rgb));
  root.style.setProperty('--theme-bg', mixDark([6, 12, 10], rgb, 0.065));
  root.style.setProperty('--theme-sidebar', mixDark([3, 8, 6], rgb, 0.045));
  root.style.setProperty('--theme-surface', mixDark([12, 20, 17], rgb, 0.09));
  root.style.setProperty('--theme-surface-high', mixDark([18, 28, 24], rgb, 0.12));
  root.style.setProperty('--theme-border', hexToRgba(upper, 0.22));
  root.style.setProperty('--theme-secondary-bg', hexToRgba(upper, 0.16));
  root.style.setProperty('--theme-aura-strong', hexToRgba(upper, 0.16));
  root.style.setProperty('--theme-aura-mid', hexToRgba(upper, 0.08));
  root.style.setProperty('--theme-grid-line', hexToRgba(upper, 0.05));

  return upper;
}
