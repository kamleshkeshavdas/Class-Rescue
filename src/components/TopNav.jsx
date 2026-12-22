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
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      {/* Compact Institutional & Prototype Context Strip */}
      <div className="border-b border-slate-200/60 bg-slate-50/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="/rscoe-logo.png"
              alt="JSPM's Rajarshi Shahu College of Engineering logo"
              className="h-6 w-auto shrink-0 object-contain"
              loading="eager"
            />
            <span className="truncate text-[11px] font-medium text-slate-700 sm:text-[12px]">
              JSPM&apos;s Rajarshi Shahu College of Engineering, Tathawade, Pune
            </span>
          </div>
          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-medium text-slate-600"
            title="Independent student hackathon prototype — not an official college product."
          >
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            <span>Student Hackathon Prototype</span>
            <span className="hidden text-slate-400 md:inline">· Not an official college product</span>
          </span>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-8 w-8 shrink-0" />
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                ClassRescue
              </span>
              {isDemoDb && (
                <span
                  className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 sm:inline-flex"
                  title="Running with isolated browser + server demo persistence (no MongoDB required)"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Demo storage
                </span>
              )}
              {isFallbackParser && (
                <span
                  className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 md:inline-flex"
                  title="No external LLM key configured; using built-in deterministic NL parser"
                >
                  Built-in parser
                </span>
              )}
            </div>
            <p className="hidden text-[11px] text-slate-500 sm:block">
              See the impact. Test the alternatives. Rescue the day.
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div
          className="flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
          role="tablist"
          aria-label="Workspace mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'live'}
            onClick={() => onModeChange('live')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
              mode === 'live'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${mode === 'live' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span>Live Timetable</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'simulation'}
            onClick={() => onModeChange('simulation')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
              mode === 'simulation'
                ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FlaskConical
              className={`h-3.5 w-3.5 ${mode === 'simulation' ? 'text-amber-600' : 'text-slate-400'}`}
            />
            <span>What-If Simulation</span>
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenHowItWorks}
            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">How it works</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">Activity</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-indigo-50 px-1.5 py-0.2 text-[11px] font-semibold text-indigo-700">
                {historyCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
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
