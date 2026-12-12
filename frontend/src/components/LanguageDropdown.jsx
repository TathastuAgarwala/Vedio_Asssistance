import React, { useEffect, useRef, useState } from 'react';

export const LANGUAGE_OPTIONS = [
  'English (Whisper / Mistral)',
  'Hinglish (Sarvam / Mistral)',
  'Hindi (Sarvam Saaras)',
];

export default function LanguageDropdown({ selectedLanguage, onSelectLanguage }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        id="lang-dropdown-btn"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-dark-surface-container theme-surface border border-dark-outline-variant text-dark-on-surface font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
      >
        <span id="lang-label">{selectedLanguage}</span>
        <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text" aria-hidden="true">
          keyboard_arrow_down
        </span>
      </button>

      {open && (
        <ul
          id="lang-menu"
          role="listbox"
          className="absolute left-0 mt-2 w-64 rounded-md bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant p-1.5 shadow-lg z-30"
        >
          {LANGUAGE_OPTIONS.map((lang) => {
            const isSelected = lang === selectedLanguage;
            return (
              <li
                key={lang}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectLanguage(lang);
                  setOpen(false);
                }}
                className={`px-3 py-2 rounded text-body-sm cursor-pointer transition-colors ${
                  isSelected
                    ? 'text-dark-primary theme-accent-text bg-dark-surface-container'
                    : 'text-dark-on-surface hover:bg-dark-surface-container'
                }`}
              >
                {lang}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
