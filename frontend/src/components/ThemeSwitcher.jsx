import React from 'react';
import { THEME_PRESETS } from '../utils/theme';

export default function ThemeSwitcher({ activeColor, onColorChange }) {
  const isPreset = THEME_PRESETS.some(
    (p) => p.color.toUpperCase() === activeColor.toUpperCase()
  );

  return (
    <div
      className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-full bg-dark-surface-container theme-surface border border-dark-outline-variant"
      role="group"
      aria-label="Workspace theme color"
    >
      <span className="font-label text-label-sm text-dark-on-surface-variant pr-1">
        Theme color
      </span>
      {THEME_PRESETS.map((preset) => {
        const selected = preset.color.toUpperCase() === activeColor.toUpperCase();
        return (
          <button
            key={preset.color}
            type="button"
            onClick={() => onColorChange(preset.color)}
            className={`cube-swatch w-4 h-4 rounded-full transition-transform duration-state-change hover:scale-110 ${
              selected ? 'swatch-ring-active' : ''
            }`}
            style={{ backgroundColor: preset.color }}
            aria-label={preset.name}
            title={preset.name}
          />
        );
      })}
      <span className="h-3.5 w-px bg-dark-outline-variant mx-0.5" aria-hidden="true" />
      <label
        className={`relative inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-dark-outline-variant bg-dark-surface-container-high theme-surface-high cursor-pointer transition-colors duration-state-change ${
          !isPreset ? 'ring-1 ring-dark-primary' : ''
        }`}
        title="Pick any custom theme color"
      >
        <span className="material-symbols-outlined text-[13px] text-dark-primary theme-accent-text" aria-hidden="true">
          palette
        </span>
        <span id="cube-color-readout" className="font-label text-label-sm text-dark-on-surface">
          {activeColor.toUpperCase()}
        </span>
        <input
          id="custom-cube-color"
          type="color"
          value={activeColor}
          onChange={(e) => onColorChange(e.target.value)}
          className="sr-only"
          aria-label="Custom theme color"
        />
      </label>
    </div>
  );
}
