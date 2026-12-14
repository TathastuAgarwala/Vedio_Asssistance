import React from 'react';

export default function MediaComposer({
  urlInput,
  onUrlChange,
  attachedFile,
  onFileChange,
  onSubmit,
  disabled,
  inputRef,
  fileInputRef,
}) {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="w-full rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-4 flex flex-col gap-4 transition-colors duration-state-change">
      <input
        id="media-url-input"
        ref={inputRef}
        type="text"
        value={urlInput}
        onChange={(e) => onUrlChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder="Paste a YouTube URL or attach a local file"
        aria-label="Paste a YouTube URL or attach a local file"
        className="w-full bg-transparent border-0 p-0 text-dark-on-surface placeholder:text-dark-outline font-body text-body-md focus:ring-0 focus:outline-none"
      />
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-md cursor-pointer transition-colors duration-state-change">
            <span className="material-symbols-outlined text-[16px] text-dark-primary theme-accent-text" aria-hidden="true">
              attach_file
            </span>
            <span id="attach-label">
              {attachedFile ? attachedFile.name : 'Attach MP4 or audio'}
            </span>
            <input
              id="media-file-input"
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/mp4,.mp4,.wav,.mp3,.m4a"
              onChange={(e) => {
                const file = e.target.files && e.target.files[0];
                onFileChange(file || null);
              }}
              className="sr-only"
            />
          </label>
          {attachedFile && (
            <button
              type="button"
              onClick={() => onFileChange(null)}
              className="text-body-sm text-dark-outline hover:text-dark-on-surface px-1.5 py-0.5 rounded"
              title="Remove file"
            >
              ×
            </button>
          )}
        </div>

        <button
          id="analyze-submit-btn"
          type="button"
          onClick={onSubmit}
          disabled={disabled || (!urlInput.trim() && !attachedFile)}
          aria-label="Analyze media"
          className="inline-flex items-center justify-center w-9 h-9 rounded bg-dark-primary text-dark-on-primary theme-accent-bg transition-colors duration-state-change disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_upward
          </span>
        </button>
      </div>
    </div>
  );
}
