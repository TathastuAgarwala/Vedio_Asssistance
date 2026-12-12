import React, { useState } from 'react';

export default function BriefNotesView({ session, onUnslopSummary }) {
  const [unslopping, setUnslopping] = useState(false);
  const [unslopError, setUnslopError] = useState('');
  const [copied, setCopied] = useState(false);

  if (!session) {
    return (
      <div className="w-full max-w-2xl rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-8 text-center flex flex-col items-center gap-3">
        <span className="material-symbols-outlined text-[32px] text-dark-primary theme-accent-text">
          description
        </span>
        <h2 className="font-title text-title-md text-dark-on-surface">No brief or notes yet</h2>
        <p className="font-body text-body-sm text-dark-on-surface-variant max-w-md">
          Analyze a YouTube video or local audio file first to generate a summary, action items, decisions, and transcript.
        </p>
      </div>
    );
  }

  const handleUnslop = async () => {
    setUnslopping(true);
    setUnslopError('');
    try {
      await onUnslopSummary(session.session_id, session.summary);
    } catch (err) {
      setUnslopError(err.message || 'Failed to unslop notes');
    } finally {
      setUnslopping(false);
    }
  };

  const handleCopyTranscript = () => {
    navigator.clipboard.writeText(session.transcript || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const hasContent = (text, emptyPhrase) => {
    const clean = (text || '').trim();
    return clean.length > 0 && clean.toLowerCase() !== emptyPhrase.toLowerCase();
  };

  const extraCards = [
    { title: 'Action items', icon: 'task_alt', text: session.action_items, empty: 'No action items found.' },
    { title: 'Key decisions', icon: 'key', text: session.key_decisions, empty: 'No key decisions found.' },
    { title: 'Open questions', icon: 'help_outline', text: session.open_questions, empty: 'No open questions found.' },
  ].filter((item) => hasContent(item.text, item.empty));

  return (
    <div className="w-full max-w-5xl flex flex-col gap-5 pb-10">
      {/* Header */}
      <div className="rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-dark-primary theme-accent-text uppercase tracking-wider">
            Brief &amp; Notes
          </span>
          <h1 className="font-headline text-headline-md text-dark-on-surface">{session.title}</h1>
          <p className="font-body text-body-sm text-dark-outline truncate max-w-xl">
            {session.source} · {session.language}
          </p>
        </div>
        {session.summary?.trim() && (
          <button
            type="button"
            onClick={handleUnslop}
            disabled={unslopping}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-dark-on-surface hover:border-dark-primary/60 font-label text-label-md transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px] text-dark-primary theme-accent-text">
              auto_fix_high
            </span>
            <span>{unslopping ? 'Unslopping…' : 'Unslop summary'}</span>
          </button>
        )}
      </div>

      {unslopError && (
        <div className="rounded bg-dark-error-container/30 border border-dark-error/50 px-4 py-2.5 text-body-sm text-dark-error">
          {unslopError}
        </div>
      )}

      {/* Summary + Transcript */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <article className="lg:col-span-3 rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text">
              summarize
            </span>
            <h2 className="font-title text-title-md text-dark-on-surface">Summary</h2>
          </div>
          <div className="font-body text-body-md text-dark-on-surface-variant whitespace-pre-wrap leading-relaxed">
            {session.summary?.trim() || 'No summary generated.'}
          </div>
        </article>

        <article className="lg:col-span-2 rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text">
                subtitles
              </span>
              <h2 className="font-title text-title-md text-dark-on-surface">Transcript</h2>
            </div>
            <button
              type="button"
              onClick={handleCopyTranscript}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface"
            >
              <span className="material-symbols-outlined text-[14px]">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <div className="font-body text-body-sm text-dark-on-surface-variant whitespace-pre-wrap max-h-72 overflow-y-auto pr-1 leading-relaxed">
            {session.transcript}
          </div>
        </article>
      </div>

      {/* Action Items, Key Decisions, Open Questions (only shown when non-empty) */}
      {extraCards.length > 0 && (
        <div
          className={`grid grid-cols-1 ${
            extraCards.length === 1
              ? 'md:grid-cols-1'
              : extraCards.length === 2
              ? 'md:grid-cols-2'
              : 'md:grid-cols-3'
          } gap-4`}
        >
          {extraCards.map((item) => (
            <article
              key={item.title}
              className="rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant p-5 flex flex-col gap-3"
            >
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text">
                  {item.icon}
                </span>
                <h3 className="font-title text-title-md text-dark-on-surface">{item.title}</h3>
              </div>
              <div className="font-body text-body-sm text-dark-on-surface-variant whitespace-pre-wrap leading-relaxed">
                {item.text}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
