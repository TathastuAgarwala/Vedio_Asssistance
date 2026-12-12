import React from 'react';

const STEPS = [
  { key: 'audio', label: 'Audio processing', icon: 'graphic_eq' },
  { key: 'transcript', label: 'Transcription', icon: 'subtitles' },
  { key: 'title', label: 'Title generation', icon: 'title' },
  { key: 'summary', label: 'Summarisation', icon: 'summarize' },
  { key: 'extract', label: 'Action & decision extraction', icon: 'checklist' },
  { key: 'rag', label: 'RAG vector index', icon: 'hub' },
];

export default function PipelineStatus({ job }) {
  if (!job) return null;

  return (
    <div className="w-full max-w-2xl rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-6 flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-[20px] text-dark-primary theme-accent-text animate-spin">
            {job.status === 'failed' ? 'error' : 'progress_activity'}
          </span>
          <h2 className="font-title text-title-md text-dark-on-surface">
            {job.status === 'failed' ? 'Pipeline failed' : 'Analysing media & building RAG index…'}
          </h2>
        </div>
        <span className="font-label text-label-sm text-dark-outline">
          Job {job.job_id}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {STEPS.map((step) => {
          const state = job.steps?.[step.key] || 'pending';
          const isDone = state === 'done';
          const isActive = state === 'active';
          const isError = state === 'error';

          return (
            <div
              key={step.key}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded border transition-colors ${
                isActive
                  ? 'border-dark-primary theme-nav-active'
                  : isDone
                  ? 'border-dark-outline-variant bg-dark-surface-container-high theme-surface-high text-dark-on-surface'
                  : isError
                  ? 'border-dark-error/60 bg-dark-error-container/20 text-dark-error'
                  : 'border-dark-outline-variant/50 text-dark-outline'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isDone ? 'check_circle' : isError ? 'cancel' : step.icon}
              </span>
              <span className="font-label text-label-md">{step.label}</span>
            </div>
          );
        })}
      </div>

      {job.status === 'failed' && job.error && (
        <div className="rounded bg-dark-error-container/30 border border-dark-error/50 px-4 py-3 text-body-sm text-dark-error">
          {job.error}
        </div>
      )}
    </div>
  );
}
