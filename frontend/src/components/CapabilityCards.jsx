import React from 'react';

export default function CapabilityCards({ onYouTubeClick, onAudioClick, onUnslopClick }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full items-stretch">
      <article
        onClick={onYouTubeClick}
        className="h-full p-5 rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant hover:border-dark-primary/50 cursor-pointer transition-colors duration-state-change flex flex-col gap-3"
      >
        <header className="flex items-center justify-between gap-2">
          <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text" aria-hidden="true">
            smart_display
          </span>
        </header>
        <div className="flex flex-col gap-1.5">
          <h3 className="font-title text-title-md text-dark-on-surface">YouTube links</h3>
          <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
            Extract audio from any YouTube URL, generate notes, and ask follow-up questions.
          </p>
        </div>
      </article>

      <article
        onClick={onAudioClick}
        className="h-full p-5 rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant hover:border-dark-primary/50 cursor-pointer transition-colors duration-state-change flex flex-col gap-3"
      >
        <header className="flex items-center justify-between gap-2">
          <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text" aria-hidden="true">
            mic
          </span>
        </header>
        <div className="flex flex-col gap-1.5">
          <h3 className="font-title text-title-md text-dark-on-surface">Meetings &amp; audio</h3>
          <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
            Import MP4, MP3, M4A, or WAV files in English or Hinglish.
          </p>
        </div>
      </article>

      <article
        onClick={onUnslopClick}
        className="h-full p-5 rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant hover:border-dark-primary/50 cursor-pointer transition-colors duration-state-change flex flex-col gap-3"
      >
        <header className="flex items-center justify-between gap-2">
          <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text" aria-hidden="true">
            auto_fix_high
          </span>
        </header>
        <div className="flex flex-col gap-1.5">
          <h3 className="font-title text-title-md text-dark-on-surface">Transcript unslop</h3>
          <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
            Strip AI phrasing and filler from your generated notes before sharing.
          </p>
        </div>
      </article>
    </div>
  );
}
