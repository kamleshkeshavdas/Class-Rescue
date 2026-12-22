import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Clock,
  ArrowRight,
  Loader2,
  Check,
} from 'lucide-react';
import { formatRoomDisplay } from '../../shared/officialData.js';
import { formatRange } from '../../shared/timeUtils.js';

const CHECK_LABELS = [
  ['facultyAvailability', 'Faculty availability'],
  ['facultyClash', 'Faculty clash verification'],
  ['classClash', 'Class clash verification'],
  ['roomAvailability', 'Room availability'],
  ['roomClash', 'Room clash verification'],
  ['roomSuitability', 'Room suitability (lab vs room)'],
  ['disruptionCompliance', 'Active disruption compliance'],
];

export function RecoveryPlanView({
  analysis,
  selectedPlanId,
  onSelectPlan,
  onRunStressTest,
  stressTestResult,
  stressTesting,
  onApply,
  applying,
  isSimulation,
}) {
  const [showDetails, setShowDetails] = useState(false);

  const selectedPlan =
    analysis.plans.find((p) => p.id === selectedPlanId) || analysis.recommendedPlan;

  if (!analysis.hasAffectedLectures) {
    return (
      <div className="animate-fade-in space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div>
            <p className="text-xs font-semibold text-emerald-950">No scheduled classes affected</p>
            <p className="mt-0.5 text-[12px] text-emerald-800/90">
              This disruption does not clash with any currently assigned class. You can still save
              it so future replacements avoid this resource.
            </p>
          </div>
        </div>
        {!isSimulation && (
          <button
            type="button"
            onClick={onApply}
            disabled={applying}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {applying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Record disruption for future checks
          </button>
        )}
      </div>
    );
  }

  if (!selectedPlan) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
        No valid recovery plan could be constructed under current constraints.
      </div>
    );
  }

  const backupCount = selectedPlan.metrics.remainingBackups;
  const backupBadge = selectedPlan.hasUnresolved
    ? { label: 'Unresolved', cls: 'bg-red-100 text-red-800' }
    : backupCount > 0
    ? { label: `${backupCount} backup option${backupCount === 1 ? '' : 's'} left`, cls: 'bg-emerald-100 text-emerald-800' }
    : { label: 'No further backup', cls: 'bg-amber-100 text-amber-800' };

  return (
    <div className="animate-fade-in space-y-4">
      {/* Invalidated previous fix alert */}
      {analysis.invalidatedPreviousFixes?.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-[12px] text-amber-900">
              <p className="font-semibold">Previous recovery invalidated</p>
              {analysis.invalidatedPreviousFixes.map((fix) => (
                <p key={fix.lectureId} className="mt-0.5 text-amber-800">
                  {fix.className} {fix.subject} ({fix.timeLabel}) previously used{' '}
                  <span className="font-medium">
                    Prof. {fix.previousFaculty}, {formatRoomDisplay(fix.previousRoom)}
                  </span>
                  , which is now blocked. Earlier disruptions remain active.
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Affected Lectures */}
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Affected classes ({analysis.affectedLectures.length})
        </p>
        <div className="space-y-1.5">
          {analysis.affectedLectures.map((lec) => (
            <div
              key={lec.id}
              className="flex items-start justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2 text-[12px]"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {lec.className} · {lec.subject}
                </span>
                <p className="text-[11px] text-slate-600">{lec.reasons.join(' · ')}</p>
              </div>
              <span className="shrink-0 text-[11px] font-medium text-slate-600">
                {lec.timeLabel}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Explain missing same-time slot */}
      {analysis.noSameTimeReason && (
        <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>{analysis.noSameTimeReason} Evaluating alternative periods below.</span>
        </div>
      )}

      {/* Recovery Plan Alternatives */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Recovery options ({analysis.plans.length})
          </p>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${backupBadge.cls}`}>
            {backupBadge.label}
          </span>
        </div>

        <div className="space-y-2">
          {analysis.plans.map((plan) => {
            const isSelected = plan.id === selectedPlan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => onSelectPlan(plan.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  isSelected
                    ? 'border-[#0F2544] bg-slate-50 ring-2 ring-[#0F2544]/20 shadow-sm'
                    : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          plan.hasUnresolved
                            ? 'bg-red-600 text-white'
                            : plan.requiresTimeShiftApproval
                            ? 'bg-amber-500 text-slate-950'
                            : plan.rank === 1
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {plan.badge}
                      </span>
                      {plan.requiresTimeShiftApproval && (
                        <span className="text-[10px] font-semibold text-amber-800">
                          Approval required
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[13.5px] font-bold text-[#0F2544]">{plan.label}</p>
                    <p className="mt-0.5 text-[11.5px] font-medium text-slate-600">{plan.summary}</p>
                  </div>
                  <div
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      isSelected
                        ? 'border-[#0F2544] bg-[#0F2544] text-white'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hero One-Click Stress Test */}
      {selectedPlan.stressTestTarget && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-indigo-600" />
              <span className="text-[12px] font-semibold text-slate-900">
                Test plan resilience
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRunStressTest(selectedPlan.stressTestTarget)}
              disabled={stressTesting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-60"
            >
              {stressTesting && <Loader2 className="h-3 w-3 animate-spin" />}
              {selectedPlan.stressTestTarget.label}
            </button>
          </div>

          {stressTestResult && (
            <div className="animate-fade-in mt-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  If{' '}
                  <strong className="text-slate-800">
                    {stressTestResult.testedDisruption.resourceType === 'room'
                      ? formatRoomDisplay(stressTestResult.testedDisruption.resourceName)
                      : stressTestResult.testedDisruption.resourceName}
                  </strong>{' '}
                  is also unavailable ({formatRange(stressTestResult.testedDisruption.startMin, stressTestResult.testedDisruption.endMin)}):
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    stressTestResult.statusLabel === 'Backup available'
                      ? 'bg-emerald-100 text-emerald-800'
                      : stressTestResult.statusLabel === 'No further backup'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {stressTestResult.statusLabel}
                </span>
              </div>
              {stressTestResult.recommendedBackup && (
                <p className="mt-1.5 text-[12px] font-medium text-slate-800">
                  Next option: {stressTestResult.recommendedBackup.label}
                </p>
              )}
              <p className="mt-1 text-[10px] text-slate-400">
                Live timetable unchanged. This stress test ran on the real scheduling engine.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Expandable: Why this decision? + Verification + Impact */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[12px] font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <span>Why this decision? &amp; Verification checks</span>
          {showDetails ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showDetails && (
          <div className="animate-fade-in space-y-4 border-t border-slate-100 px-3.5 py-3 text-[12px]">
            {/* Per-lecture explanation & rejected candidates */}
            <div className="space-y-2.5">
              {selectedPlan.changes.map((ch) => (
                <div key={ch.lectureId} className="space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    {ch.className} {ch.subject}: <span className="font-normal text-slate-600">{ch.reason}</span>
                  </p>
                  {ch.rejectedCandidates?.length > 0 && (
                    <ul className="space-y-1 pl-2 text-[11px] text-slate-600">
                      {ch.rejectedCandidates.map((rej) => (
                        <li key={`${rej.resourceType}-${rej.name}`} className="flex items-start gap-1.5">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                          <span>
                            <strong className="text-slate-700">{rej.name}</strong> — {rej.reason}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            {/* Independent Verification Panel */}
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Independent Constraint Verification
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {CHECK_LABELS.map(([key, label]) => {
                  const passed = selectedPlan.validation.checks[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center gap-1.5 rounded-md border border-slate-100 bg-slate-50/70 px-2 py-1.5 text-[11px]"
                    >
                      {passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                      )}
                      <span className={passed ? 'text-slate-700' : 'font-medium text-red-700'}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Compact Impact Summary */}
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Recovery Impact
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-4">
                <div className="rounded-md bg-slate-50 px-2 py-1.5">
                  <span className="text-slate-500">Recovered</span>
                  <p className="font-semibold text-slate-900">
                    {selectedPlan.metrics.recoveredLectures}/{selectedPlan.metrics.affectedLectures}
                  </p>
                </div>
                <div className="rounded-md bg-slate-50 px-2 py-1.5">
                  <span className="text-slate-500">Time shifts</span>
                  <p className="font-semibold text-slate-900">{selectedPlan.metrics.timeChanges}</p>
                </div>
                <div className="rounded-md bg-slate-50 px-2 py-1.5">
                  <span className="text-slate-500">Faculty / Room</span>
                  <p className="font-semibold text-slate-900">
                    {selectedPlan.metrics.facultyChanges} / {selectedPlan.metrics.roomChanges}
                  </p>
                </div>
                <div className="rounded-md bg-slate-50 px-2 py-1.5">
                  <span className="text-slate-500">New clashes</span>
                  <p className="font-semibold text-emerald-700">
                    {selectedPlan.metrics.newClashes}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Primary Apply Action */}
      <button
        type="button"
        onClick={onApply}
        disabled={applying}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2544] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#17345E] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {applying ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ArrowRight className="h-4 w-4" />
        )}
        {isSimulation
          ? 'Apply verified changes to live timetable'
          : selectedPlan.hasUnresolved
          ? 'Confirm timetable update (with unresolved class)'
          : 'Approve & apply recovery plan'}
      </button>
    </div>
  );
}
