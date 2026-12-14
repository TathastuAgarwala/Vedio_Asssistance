import React from 'react';

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  activeNav,
  onSelectNav,
  onNewAnalysis,
  sessions,
  activeSessionId,
  onSelectSession,
  engineLabel,
}) {
  return (
    <aside
      id="sidebar"
      className={`${
        collapsed ? 'w-[72px] px-2.5' : 'w-60 p-gutter-md'
      } shrink-0 bg-dark-surface-container-lowest theme-sidebar border-r border-dark-outline-variant flex flex-col justify-between py-4 min-h-screen transition-all duration-surface-enter`}
    >
      <div className="flex flex-col gap-5">
        {/* Brand Header */}
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} gap-2 px-1`}>
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-dark-primary theme-accent-bg shadow-sm" aria-hidden="true" />
              <span className="font-title text-title-md text-dark-on-surface tracking-tight">
                ConvoMind
              </span>
            </div>
          )}
          <button
            id="sidebar-collapse-btn"
            type="button"
            onClick={onToggleCollapse}
            aria-label="Toggle sidebar"
            className="inline-flex items-center justify-center w-8 h-8 rounded border border-dark-outline-variant bg-dark-surface-container-low theme-surface text-dark-on-surface-variant hover:text-dark-primary transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              dock_to_left
            </span>
          </button>
        </div>

        {/* New Analysis Button */}
        <button
          id="new-analysis-btn"
          type="button"
          onClick={onNewAnalysis}
          title="New analysis"
          className={`w-full inline-flex items-center ${
            collapsed ? 'justify-center px-0' : 'justify-start px-3.5'
          } gap-2.5 py-2.5 rounded bg-dark-surface-container-high theme-surface-high border border-dark-outline-variant text-dark-on-surface font-label text-label-lg transition-colors duration-state-change hover:border-dark-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary`}
        >
          <span className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text" aria-hidden="true">
            add
          </span>
          {!collapsed && <span>New analysis</span>}
        </button>

        {/* Workspace Navigation */}
        <nav aria-label="Workspace tools" className="flex flex-col gap-1.5">
          {!collapsed && (
            <span className="px-2 pb-1 font-label text-label-md text-dark-outline">
              Workspace
            </span>
          )}

          <button
            type="button"
            onClick={() => onSelectNav('audio-chat')}
            title="Audio chat"
            className={`nav-item w-full flex items-center ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            } gap-2.5 py-2 rounded font-label text-label-lg transition-colors duration-state-change text-left ${
              activeNav === 'audio-chat'
                ? 'theme-nav-active bg-dark-secondary-container text-dark-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chat_bubble_outline
            </span>
            {!collapsed && <span>Audio chat</span>}
          </button>

          <button
            type="button"
            onClick={() => onSelectNav('brief-notes')}
            title="Brief & notes"
            className={`nav-item w-full flex items-center ${
              collapsed ? 'justify-center px-0' : 'px-2.5'
            } gap-2.5 py-2 rounded font-label text-label-lg transition-colors duration-state-change text-left ${
              activeNav === 'brief-notes'
                ? 'theme-nav-active bg-dark-secondary-container text-dark-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              description
            </span>
            {!collapsed && <span>Brief &amp; notes</span>}
          </button>
        </nav>

        {/* Recordings Section */}
        {!collapsed && (
          <div className="flex flex-col gap-2 pt-2 border-t border-dark-outline-variant/60 theme-border">
            <span className="px-2 font-label text-label-md text-dark-outline">
              Recordings
            </span>
            {sessions.length === 0 ? (
              <p id="recordings-empty" className="px-2 font-body text-body-sm text-dark-outline">
                No recordings yet
              </p>
            ) : (
              <ul className="flex flex-col gap-1 max-h-60 overflow-y-auto pr-1">
                {sessions.map((session) => {
                  const isActive = session.session_id === activeSessionId;
                  return (
                    <li key={session.session_id}>
                      <button
                        type="button"
                        onClick={() => onSelectSession(session.session_id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded font-body text-body-sm truncate transition-colors duration-state-change ${
                          isActive
                            ? 'theme-nav-active font-medium'
                            : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
                        }`}
                        title={session.title}
                      >
                        {session.title}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Bottom Engine Status */}
      <div className="pt-4">
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
          } py-2.5 rounded-md bg-dark-surface-container theme-surface border border-dark-outline-variant`}
          title={engineLabel}
        >
          <span
            className="material-symbols-outlined text-[18px] text-dark-primary theme-accent-text shrink-0"
            aria-hidden="true"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            check_circle
          </span>
          {!collapsed && (
            <span className="font-label text-label-md text-dark-on-surface truncate">
              {engineLabel}
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}
