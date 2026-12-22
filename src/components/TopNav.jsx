import React from 'react';
import { History, RotateCcw, HelpCircle, FlaskConical, Radio } from 'lucide-react';
import { BrandMark } from './BrandMark.jsx';

export function TopNav({
  mode,
  onModeChange,
  historyCount,
  onOpenHistory,
  onOpenHowItWorks,
  onRequestReset,
  systemStatus,
}) {
  const isDemoDb = systemStatus?.database?.mode !== 'mongodb';
  const isFallbackParser = !systemStatus?.parser?.llmConfigured;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-300 bg-white shadow-[0_1px_4px_rgba(15,23,42,0.06)]">
      {/* Compact Institutional & Prototype Context Strip */}
      <div className="border-b border-slate-300/80 bg-[#0F2544] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/rscoe-logo.png"
              alt="JSPM's Rajarshi Shahu College of Engineering logo"
              className="h-6 w-auto shrink-0 rounded-sm bg-white/95 p-0.5 object-contain"
              loading="eager"
            />
            <span className="truncate text-[11px] font-semibold tracking-[0.01em] text-slate-100 sm:text-[12px]">
              JSPM&apos;s Rajarshi Shahu College of Engineering, Tathawade, Pune
            </span>
          </div>
          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white"
            title="Independent student hackathon prototype — not an official college product."
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span>Student Hackathon Prototype</span>
            <span className="hidden text-slate-300 md:inline">· Not an official college product</span>
          </span>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-8 w-8 shrink-0" />
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-[16px] font-bold tracking-tight text-[#0F2544]">
                ClassRescue
              </span>
              {isDemoDb && (
                <span
                  className="hidden items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 sm:inline-flex"
                  title="Running with isolated browser + server demo persistence (no MongoDB required)"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Demo storage
                </span>
              )}
              {isFallbackParser && (
                <span
                  className="hidden items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 md:inline-flex"
                  title="No external LLM key configured; using built-in deterministic NL parser"
                >
                  Built-in parser
                </span>
              )}
            </div>
            <p className="hidden text-[11px] font-medium text-slate-600 sm:block">
              See the impact. Test the alternatives. Rescue the day.
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div
          className="flex items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5 shadow-inner"
          role="tablist"
          aria-label="Workspace mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            onClick={() => onModeChange('live')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
              mode === 'live'
                ? 'bg-[#0F2544] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/70 hover:text-[#0F2544]'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${mode === 'live' ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span>Live Timetable</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'simulation'}
            onClick={() => onModeChange('simulation')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
              mode === 'simulation'
                ? 'bg-amber-500 text-slate-950 ring-1 ring-amber-600 shadow-sm'
                : 'text-slate-700 hover:bg-amber-50 hover:text-amber-900'
            }`}
          >
            <FlaskConical
              className={`h-3.5 w-3.5 ${mode === 'simulation' ? 'text-slate-950' : 'text-amber-600'}`}
            />
            <span>What-If Simulation</span>
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenHowItWorks}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 hover:text-[#0F2544]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-slate-600" />
            <span className="hidden lg:inline">How it works</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5 text-slate-600" />
            <span className="hidden sm:inline">Activity</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-[#0F2544] px-1.5 py-0.2 text-[11px] font-bold text-white">
                {historyCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-red-400 hover:bg-red-50 hover:text-red-700"
            title="Reset timetable to official dataset"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>
    </header>
  );
}
