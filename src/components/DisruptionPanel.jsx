import React from 'react';
import {
  Sparkles,
  Loader2,
  UserX,
  FlaskConical,
  Layers,
  ShieldAlert,
  AlertCircle,
  HelpCircle,
  X,
} from 'lucide-react';
import { JUDGE_SCENARIOS } from '../lib/scenarios.js';
import { RecoveryPlanView } from './RecoveryPlanView.jsx';
import { formatRange } from '../../shared/timeUtils.js';
import { formatRoomDisplay } from '../../shared/officialData.js';

const SCENARIO_ICONS = {
  'user-x': UserX,
  flask: FlaskConical,
  layers: Layers,
  'shield-alert': ShieldAlert,
  'alert-circle': AlertCircle,
  'help-circle': HelpCircle,
};

export function DisruptionPanel({
  inputText,
  onInputChange,
  onSubmit,
  analyzing,
  error,
  parsedResult,
  analysis,
  selectedPlanId,
  onSelectPlan,
  onRunStressTest,
  stressTestResult,
  stressTesting,
  onApply,
  applying,
  onClearProposal,
  onSelectClarification,
  onRunScenario,
  isSimulation,
}) {
  const showClarification = parsedResult && !parsedResult.ok && parsedResult.requiresClarification;

  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-[0_2px_6px_rgba(15,23,42,0.06)]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2544]">
            What went wrong today?
          </h2>
          <p className="mt-0.5 text-[12px] font-medium text-slate-600">
            Describe a teacher absence, room issue or lab disruption.
          </p>
        </div>
        {(analysis || showClarification) && (
          <button
            type="button"
            onClick={onClearProposal}
            className="rounded-lg border border-transparent p-1.5 text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
            title="Clear current analysis"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(inputText);
        }}
        className="mt-4 space-y-2.5"
      >
        <div className="relative">
          <textarea
            value={inputText}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSubmit(inputText);
              }
            }}
            rows={2}
            placeholder="Patil sir is on leave after 11..."
            aria-label="Describe the timetable disruption"
            className="w-full resize-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-[13px] font-medium text-slate-900 placeholder:text-slate-500 focus:border-[#0F2544] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20"
          />
        </div>

        <button
          type="submit"
          disabled={analyzing || !inputText.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2544] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#17345E] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {analyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing constraints...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Find recovery plan
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          {error}
        </div>
      )}

      {/* Clarification Workflow */}
      {showClarification && (
        <div className="animate-fade-in mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
          <div className="flex items-start gap-2">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="w-full">
              <p className="text-[12px] font-semibold text-amber-950">Need a quick clarification</p>
              <p className="mt-0.5 text-[12px] text-amber-900">
                {parsedResult.clarificationQuestion}
              </p>
              {parsedResult.clarificationOptions?.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {parsedResult.clarificationOptions.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onSelectClarification(opt.prompt)}
                      className="rounded-lg border border-amber-300/80 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 transition hover:bg-amber-100"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Parsed disruption chip + recovery workflow */}
      {parsedResult?.ok && analysis && (
        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Disruption understood
              </p>
              <span className="text-[10px] font-medium text-slate-400">
                {parsedResult.parserSource === 'gemini'
                  ? 'Gemini AI + validated'
                  : 'Built-in NL parser'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {parsedResult.disruptions.map((d, idx) => (
                <span
                  key={`${d.resourceName}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {d.resourceType === 'room' ? formatRoomDisplay(d.resourceName) : `Prof. ${d.resourceName}`}{' '}
                  · {formatRange(d.startMin, d.endMin)} · {d.disruptionReason}
                </span>
              ))}
            </div>
          </div>

          <RecoveryPlanView
            analysis={analysis}
            selectedPlanId={selectedPlanId}
            onSelectPlan={onSelectPlan}
            onRunStressTest={onRunStressTest}
            stressTestResult={stressTestResult}
            stressTesting={stressTesting}
            onApply={onApply}
            applying={applying}
            isSimulation={isSimulation}
          />
        </div>
      )}

      {/* Compact "Try a scenario" section for independent exploration */}
      {!analysis && !showClarification && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Try a scenario
            </p>
            <span className="text-[11px] text-slate-400">
              Runs the real engine
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {JUDGE_SCENARIOS.map((sc) => {
              const Icon = SCENARIO_ICONS[sc.icon] || Sparkles;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onRunScenario(sc)}
                  className="group flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-xs ring-1 ring-slate-200/80 transition group-hover:text-indigo-600 group-hover:ring-indigo-200">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-slate-800 group-hover:text-indigo-900">
                      {sc.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">{sc.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-[11px] text-slate-400">
            Try a sample disruption above or type your own message.
          </p>
        </div>
      )}
    </div>
  );
}
