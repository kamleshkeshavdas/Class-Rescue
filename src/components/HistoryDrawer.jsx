import React, { useState } from 'react';
import { X, Undo2, History, Megaphone, Copy, Check, AlertCircle } from 'lucide-react';
import { formatRoomDisplay } from '../../shared/officialData.js';

export function HistoryDrawer({
  open,
  onClose,
  history = [],
  notices = [],
  onUndo,
  undoing,
  undoError,
}) {
  const [tab, setTab] = useState('history');
  const [copiedId, setCopiedId] = useState(null);

  if (!open) return null;

  async function copyNotice(n) {
    try {
      await navigator.clipboard.writeText(n.text);
      setCopiedId(n.id);
      setTimeout(() => setCopiedId((prev) => (prev === n.id ? null : prev)), 2000);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="animate-fade-in relative flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-[15px] font-semibold text-slate-900">Activity &amp; Notices</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close activity drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 px-5 pt-2">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
              tab === 'history'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Change history ({history.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('notices')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
              tab === 'notices'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            Notices ({notices.length})
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'history' && (
            <div className="space-y-4">
              {history.length > 0 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onUndo}
                    disabled={undoing}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    {undoing ? 'Verifying safe undo...' : 'Undo last approved change'}
                  </button>
                  {undoError && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{undoError}</span>
                    </div>
                  )}
                </div>
              )}

              {history.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  No approved timetable changes yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {[...history].reverse().map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                    >
                      <p className="text-[11px] font-medium text-slate-400">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                      {entry.rawInput && (
                        <p className="mt-0.5 text-[12px] font-medium text-slate-900">
                          “{entry.rawInput}”
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-600">{entry.summary}</p>
                      {entry.changes?.length > 0 && (
                        <div className="mt-2 space-y-1 border-t border-slate-200/70 pt-2">
                          {entry.changes.map((c) => (
                            <p key={c.lectureId} className="text-[11px] text-slate-700">
                              <strong className="text-slate-900">
                                {c.className} {c.subject}:
                              </strong>{' '}
                              {c.status === 'unresolved'
                                ? 'Marked unresolved'
                                : `${c.previous.faculty} / ${formatRoomDisplay(c.previous.room)} → ${c.proposed.faculty} / ${formatRoomDisplay(c.proposed.room)}`}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notices' && (
            <div className="space-y-3">
              {notices.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  Notices are generated automatically after you approve a recovery plan.
                </p>
              ) : (
                notices.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  >
                    <p className="text-[12px] leading-relaxed text-slate-800">{n.text}</p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">
                        {n.className} · {n.subject}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyNotice(n)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50"
                      >
                        {copiedId === n.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
