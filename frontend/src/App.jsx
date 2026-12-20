import React, { useEffect, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import LanguageDropdown, { LANGUAGE_OPTIONS } from './components/LanguageDropdown';
import HolocronCube from './components/HolocronCube';
import ThemeSwitcher from './components/ThemeSwitcher';
import MediaComposer from './components/MediaComposer';
import CapabilityCards from './components/CapabilityCards';
import PipelineStatus from './components/PipelineStatus';
import BriefNotesView from './components/BriefNotesView';
import AudioChatView from './components/AudioChatView';
import { applyThemeColor } from './utils/theme';

export default function App() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeNav, setActiveNav] = useState('audio-chat');
  const [selectedLanguage, setSelectedLanguage] = useState(LANGUAGE_OPTIONS[0]);
  const [themeColor, setThemeColor] = useState('#5AF0B3');
  const [engineLabel, setEngineLabel] = useState('Sarvam & Mistral ready');

  const [urlInput, setUrlInput] = useState('');
  const [attachedFile, setAttachedFile] = useState(null);

  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [activeJob, setActiveJob] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mistralKey, setMistralKey] = useState('');
  const [sarvamKey, setSarvamKey] = useState('');
  const [savingKeys, setSavingKeys] = useState(false);

  const urlInputRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    applyThemeColor(themeColor);
  }, [themeColor]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.engine_label) setEngineLabel(data.engine_label);
      })
      .catch(() => {});

    fetch('/api/sessions')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.sessions) {
          setSessions(data.sessions);
          const savedId = sessionStorage.getItem('convomind_active_session_id');
          if (savedId && data.sessions.some((s) => s.session_id === savedId)) {
            fetch(`/api/sessions/${savedId}`)
              .then((r) => (r.ok ? r.json() : null))
              .then((sessionData) => {
                if (sessionData) setActiveSession(sessionData);
              })
              .catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, []);

  // Poll running job until completed or failed
  useEffect(() => {
    if (!activeJob || activeJob.status !== 'processing') return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/jobs/${activeJob.job_id}`);
        if (!res.ok) return;
        const data = await res.json();
        setActiveJob(data);
        if (data.status === 'completed' && data.result) {
          sessionStorage.setItem('convomind_active_session_id', data.result.session_id);
          setActiveSession(data.result);
          setSessions((prev) => {
            const exists = prev.some((s) => s.session_id === data.result.session_id);
            if (exists) return prev;
            return [
              {
                session_id: data.result.session_id,
                title: data.result.title,
                source: data.result.source,
                language: data.result.language,
                created_at: data.result.created_at,
              },
              ...prev,
            ];
          });
          setActiveNav('audio-chat');
          setActiveJob(null);
        }
      } catch (_) {}
    }, 1500);
    return () => clearInterval(timer);
  }, [activeJob]);

  const handleAnalyze = async () => {
    if (!urlInput.trim() && !attachedFile) return;
    setSubmitError('');
    setActiveSession(null);

    const formData = new FormData();
    formData.append('language', selectedLanguage);
    if (attachedFile) {
      formData.append('file', attachedFile);
    } else {
      formData.append('url', urlInput.trim());
    }

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to start analysis');
      }
      setActiveJob({
        job_id: data.job_id,
        status: 'processing',
        steps: {
          audio: 'pending',
          transcript: 'pending',
          title: 'pending',
          summary: 'pending',
          extract: 'pending',
          rag: 'pending',
        },
      });
    } catch (err) {
      setSubmitError(err.message || 'Could not reach backend server');
    }
  };

  const handleSelectSession = async (sessionId) => {
    setActiveJob(null);
    setSubmitError('');
    const res = await fetch(`/api/sessions/${sessionId}`);
    if (res.ok) {
      const data = await res.json();
      sessionStorage.setItem('convomind_active_session_id', sessionId);
      setActiveSession(data);
    }
  };

  const handleNewAnalysis = () => {
    sessionStorage.removeItem('convomind_active_session_id');
    setActiveSession(null);
    setActiveJob(null);
    setSubmitError('');
    setUrlInput('');
    setAttachedFile(null);
    setActiveNav('audio-chat');
  };

  const handleSendChat = async (sessionId, question) => {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, question }),
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch (_) {
      throw new Error(`Server returned invalid response (${res.status})`);
    }
    if (!res.ok) {
      throw new Error(data.detail || `Chat request failed (${res.status})`);
    }
    setActiveSession((prev) =>
      prev && prev.session_id === sessionId
        ? { ...prev, chat_history: data.chat_history }
        : prev
    );
  };

  const handleUnslopSummary = async (sessionId, text) => {
    const res = await fetch('/api/unslop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, text }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || 'Unslop request failed');
    }
    setActiveSession((prev) =>
      prev && prev.session_id === sessionId
        ? { ...prev, summary: data.cleaned_text }
        : prev
    );
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingKeys(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mistral_api_key: mistralKey || null,
          sarvam_api_key: sarvamKey || null,
        }),
      });
      const data = await res.json();
      if (data?.engine_label) setEngineLabel(data.engine_label);
      setSettingsOpen(false);
      setMistralKey('');
      setSarvamKey('');
    } finally {
      setSavingKeys(false);
    }
  };

  const showHero = !activeJob && !activeSession && activeNav === 'audio-chat';

  return (
    <div className="flex min-h-screen w-full bg-dark-surface theme-bg">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        onNewAnalysis={handleNewAnalysis}
        sessions={sessions}
        activeSessionId={activeSession?.session_id}
        onSelectSession={handleSelectSession}
        engineLabel={engineLabel}
      />

      <main className="flex-1 min-h-screen bg-dark-surface theme-bg forest-aura relative flex flex-col">
        <div className="forest-grid absolute inset-0 pointer-events-none" aria-hidden="true" />

        {/* Top Bar */}
        <header className="relative z-10 flex items-center justify-between px-6 py-4">
          <LanguageDropdown
            selectedLanguage={selectedLanguage}
            onSelectLanguage={setSelectedLanguage}
          />
        </header>

        {/* Main Content */}
        <section className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 pb-8 pt-2">
          {activeJob ? (
            <div className="w-full flex flex-col items-center gap-4">
              <PipelineStatus job={activeJob} />
              {activeJob.status === 'failed' && (
                <button
                  type="button"
                  onClick={handleNewAnalysis}
                  className="px-4 py-2 rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-label-md text-dark-on-surface hover:border-dark-primary/50"
                >
                  Try another source
                </button>
              )}
            </div>
          ) : activeNav === 'brief-notes' ? (
            <BriefNotesView
              session={activeSession}
              onUnslopSummary={handleUnslopSummary}
            />
          ) : activeSession ? (
            <AudioChatView
              session={activeSession}
              onSendMessage={handleSendChat}
              onOpenNotes={() => setActiveNav('brief-notes')}
            />
          ) : showHero ? (
            <div className="w-full max-w-2xl flex flex-col items-center gap-6">
              <div className="flex flex-col items-center gap-3">
                <HolocronCube />
                <ThemeSwitcher
                  activeColor={themeColor}
                  onColorChange={setThemeColor}
                />
              </div>

              <MediaComposer
                urlInput={urlInput}
                onUrlChange={setUrlInput}
                attachedFile={attachedFile}
                onFileChange={setAttachedFile}
                onSubmit={handleAnalyze}
                disabled={Boolean(activeJob)}
                inputRef={urlInputRef}
                fileInputRef={fileInputRef}
              />

              {submitError && (
                <div className="w-full rounded bg-dark-error-container/30 border border-dark-error/50 px-4 py-2.5 text-body-sm text-dark-error">
                  {submitError}
                </div>
              )}

              <CapabilityCards
                onYouTubeClick={() => {
                  if (!urlInput.trim()) {
                    setUrlInput('https://youtu.be/cgFuwc9XuOQ');
                  }
                  urlInputRef.current?.focus();
                }}
                onAudioClick={() => fileInputRef.current?.click()}
                onUnslopClick={() => setActiveNav('brief-notes')}
              />
            </div>
          ) : null}
        </section>

        {settingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <form
              onSubmit={handleSaveSettings}
              className="w-full max-w-md rounded-lg bg-dark-surface-container theme-surface border border-dark-outline-variant p-6 flex flex-col gap-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-md text-dark-on-surface">API Keys</h2>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="text-dark-outline hover:text-dark-on-surface text-lg leading-none"
                >
                  ×
                </button>
              </div>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Keys are saved locally to <code className="text-dark-primary">.env</code> for Mistral AI and Sarvam AI.
              </p>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant">MISTRAL_API_KEY</span>
                <input
                  type="password"
                  value={mistralKey}
                  onChange={(e) => setMistralKey(e.target.value)}
                  placeholder="Enter Mistral API key"
                  className="rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant px-3 py-2 text-body-sm text-dark-on-surface focus:outline-none focus:border-dark-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant">SARVAM_API_KEY (Hinglish/Hindi &amp; fallback)</span>
                <input
                  type="password"
                  value={sarvamKey}
                  onChange={(e) => setSarvamKey(e.target.value)}
                  placeholder="Enter Sarvam API key"
                  className="rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant px-3 py-2 text-body-sm text-dark-on-surface focus:outline-none focus:border-dark-primary"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="px-3.5 py-2 rounded border border-dark-outline-variant text-label-md text-dark-on-surface-variant hover:text-dark-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingKeys}
                  className="px-4 py-2 rounded theme-accent-bg font-label text-label-md disabled:opacity-50"
                >
                  {savingKeys ? 'Saving…' : 'Save keys'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
