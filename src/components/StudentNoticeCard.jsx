import React, { useState } from 'react';
import { Copy, Check, Megaphone } from 'lucide-react';

export function StudentNoticeCard({ notices = [], onOpenHistory }) {
  const [copiedId, setCopiedId] = useState(null);

  if (!notices || notices.length === 0) return null;

  const latest = notices.slice(0, 3);

  async function handleCopy(notice) {
    try {
      await navigator.clipboard.writeText(notice.text);
      setCopiedId(notice.id);
      setTimeout(() => setCopiedId((prev) => (prev === notice.id ? null : prev)), 2000);
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = notice.text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(notice.id);
      setTimeout(() => setCopiedId((prev) => (prev === notice.id ? null : prev)), 2000);
    }
  }

  return (
    <div className="animate-fade-in rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <Megaphone className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-emerald-950">Student Notice Ready</h3>
            <p className="text-[11px] text-emerald-800/80">Copy and share with the class group</p>
          </div>
        </div>
        {notices.length > 3 && onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-[11px] font-medium text-emerald-800 underline-offset-2 hover:underline"
          >
            View all ({notices.length})
          </button>
        )}
      </div>

      <div className="mt-3 space-y-2">
        {latest.map((notice) => {
          const isCopied = copiedId === notice.id;
          return (
            <div
              key={notice.id}
              className="flex flex-col justify-between gap-2 rounded-lg border border-emerald-200/70 bg-white px-3 py-2.5 sm:flex-row sm:items-center"
            >
              <p className="text-[12px] leading-relaxed text-slate-800">{notice.text}</p>
              <button
                type="button"
                onClick={() => handleCopy(notice)}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  isCopied
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy notice
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
