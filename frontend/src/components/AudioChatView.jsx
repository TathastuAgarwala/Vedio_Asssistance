import React, { useEffect, useRef, useState } from 'react';

export default function AudioChatView({ session, onSendMessage, onOpenNotes }) {
  const [question, setQuestion] = useState('');
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.chat_history?.length, pendingQuestion]);

  const handleSubmit = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const trimmed = question.trim();
    if (!trimmed || sending || !session?.session_id) return;
    setQuestion('');
    setPendingQuestion(trimmed);
    setError('');
    setSending(true);
    try {
      await onSendMessage(session.session_id, trimmed);
    } catch (err) {
      setError(err.message || 'Failed to get answer from RAG engine');
      setQuestion(trimmed);
    } finally {
      setPendingQuestion('');
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      handleSubmit();
    }
  };

  return (
    <div className="w-full max-w-4xl flex flex-col gap-4 h-[calc(100vh-110px)]">
      {/* Session Header */}
      <div className="rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant px-5 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-dark-primary theme-accent-bg" />
            <span className="font-label text-label-sm text-dark-primary theme-accent-text uppercase tracking-wider">
              RAG Audio Chat
            </span>
          </div>
          <h1 className="font-title text-title-md text-dark-on-surface truncate">
            {session.title}
          </h1>
          <p className="font-body text-body-sm text-dark-outline truncate">
            {session.source} · {session.language}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNotes}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-dark-on-surface font-label text-label-md hover:border-dark-primary/60 transition-colors"
        >
          <span className="material-symbols-outlined text-[16px] text-dark-primary theme-accent-text">
            description
          </span>
          <span>View brief &amp; notes</span>
        </button>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-5 flex flex-col gap-4">
        {(!session.chat_history || session.chat_history.length === 0) ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-10">
            <span className="material-symbols-outlined text-[36px] text-dark-primary theme-accent-text">
              forum
            </span>
            <h2 className="font-title text-title-md text-dark-on-surface">
              Ask anything about this recording
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant max-w-md">
              Your transcript is indexed in ChromaDB. Ask questions about topics, speakers, decisions, or specific details.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {[
                'What is the main topic of this video?',
                'Summarize the key takeaways',
                'Were any action items or next steps mentioned?',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setQuestion(suggestion)}
                  className="px-3 py-1.5 rounded-full bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface hover:border-dark-primary/50 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          session.chat_history.map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={idx}
                className={`flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <span className="font-label text-label-sm text-dark-outline px-1">
                  {isUser ? 'You' : 'ConvoMind RAG'}
                </span>
                <div
                  className={`max-w-[85%] rounded-md px-4 py-3 font-body text-body-md whitespace-pre-wrap leading-relaxed ${
                    isUser
                      ? 'theme-nav-active border border-dark-primary/30'
                      : 'bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-dark-on-surface'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <>
            {pendingQuestion && (
              <div className="flex flex-col gap-1 items-end">
                <span className="font-label text-label-sm text-dark-outline px-1">You</span>
                <div className="max-w-[85%] rounded-md px-4 py-3 font-body text-body-md whitespace-pre-wrap leading-relaxed theme-nav-active border border-dark-primary/30">
                  {pendingQuestion}
                </div>
              </div>
            )}
            <div className="flex items-start flex-col gap-1">
              <span className="font-label text-label-sm text-dark-outline px-1">ConvoMind RAG</span>
              <div className="rounded-md px-4 py-3 bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-dark-on-surface-variant font-body text-body-sm">
                Searching transcript &amp; generating answer…
              </div>
            </div>
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="rounded bg-dark-error-container/30 border border-dark-error/50 px-4 py-2 text-body-sm text-dark-error shrink-0">
          {error}
        </div>
      )}

      {/* Chat Input */}
      <div
        className="rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-3 flex items-center gap-3 shrink-0"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={sending}
          placeholder="Ask a question about the transcript…"
          className="flex-1 bg-transparent border-0 p-1 text-dark-on-surface placeholder:text-dark-outline font-body text-body-md focus:ring-0 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={sending || !question.trim()}
          aria-label="Send question"
          className="inline-flex items-center justify-center w-9 h-9 rounded bg-dark-primary text-dark-on-primary theme-accent-bg transition-colors duration-state-change disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
        </button>
      </div>
    </div>
  );
}
