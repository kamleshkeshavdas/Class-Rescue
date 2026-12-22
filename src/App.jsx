import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import {
  loadWorkspace,
  analyzeDisruption,
  stressTestPlan,
  applyRecoveryPlan,
  undoLastChange,
  resetDemoWorkspace,
} from './lib/api.js';
import { TopNav } from './components/TopNav.jsx';
import { SummaryRow } from './components/SummaryRow.jsx';
import { TimetableGrid } from './components/TimetableGrid.jsx';
import { DisruptionPanel } from './components/DisruptionPanel.jsx';
import { StudentNoticeCard } from './components/StudentNoticeCard.jsx';
import { HistoryDrawer } from './components/HistoryDrawer.jsx';
import { HowItWorksModal } from './components/HowItWorksModal.jsx';
import { formatRoomDisplay } from '../shared/officialData.js';
import { formatRangeShort } from '../shared/timeUtils.js';

export default function App() {
  const [liveState, setLiveState] = useState(null);
  const [systemStatus, setSystemStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Modes: 'live' | 'simulation'
  const [mode, setMode] = useState('live');
  const [simState, setSimState] = useState(null);

  // Disruption workflow state
  const [inputText, setInputText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [panelError, setPanelError] = useState('');
  const [parsedResult, setParsedResult] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [stressTestResult, setStressTestResult] = useState(null);
  const [stressTesting, setStressTesting] = useState(false);
  const [applying, setApplying] = useState(false);

  // Feedback & drawers
  const [bannerNotice, setBannerNotice] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState('');

  const fetchInitial = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await loadWorkspace();
      setLiveState(data.state);
      setSystemStatus(data.system);
    } catch (err) {
      setLoadError(err.message || 'Could not load ClassRescue workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitial();
  }, [fetchInitial]);

  const activeState = mode === 'simulation' && simState ? simState : liveState;

  const clearProposal = useCallback(() => {
    setParsedResult(null);
    setAnalysis(null);
    setSelectedPlanId(null);
    setStressTestResult(null);
    setPanelError('');
  }, []);

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    if (nextMode === 'simulation') {
      setSimState(structuredClone(liveState));
      setMode('simulation');
    } else {
      setMode('live');
      setSimState(null);
    }
    clearProposal();
  };

  const handleDiscardSimulation = () => {
    setMode('live');
    setSimState(null);
    clearProposal();
    setBannerNotice('Simulation discarded. Your live timetable is unchanged.');
    setTimeout(() => setBannerNotice(''), 3500);
  };

  const runAnalysis = useCallback(
    async (text, overrideState = null, { autoStressTest = false } = {}) => {
      const trimmed = (text || '').trim();
      if (!trimmed) return;
      setAnalyzing(true);
      setPanelError('');
      setStressTestResult(null);
      try {
        const targetState = overrideState || (mode === 'simulation' ? simState : null);
        const res = await analyzeDisruption(trimmed, targetState);
        setParsedResult(res.parsed);
        setAnalysis(res.analysis);
        const rec = res.analysis?.recommendedPlan || null;
        setSelectedPlanId(rec?.id || null);

        if (autoStressTest && rec?.stressTestTarget) {
          setStressTesting(true);
          try {
            const st = await stressTestPlan(
              rec.stressTestTarget,
              res.analysis.newDisruptions,
              targetState
            );
            setStressTestResult(st.stressTest);
          } finally {
            setStressTesting(false);
          }
        }
      } catch (err) {
        setPanelError(err.message || 'Unable to analyze disruption.');
      } finally {
        setAnalyzing(false);
      }
    },
    [mode, simState]
  );

  const handleSelectPlan = (planId) => {
    setSelectedPlanId(planId);
    setStressTestResult(null);
  };

  const handleRunStressTest = async (target) => {
    if (!target || !analysis) return;
    setStressTesting(true);
    setPanelError('');
    try {
      const base = mode === 'simulation' ? simState : null;
      const res = await stressTestPlan(target, analysis.newDisruptions, base);
      setStressTestResult(res.stressTest);
    } catch (err) {
      setPanelError(err.message || 'Stress test failed.');
    } finally {
      setStressTesting(false);
    }
  };

  const handleApply = async () => {
    if (!analysis || applying) return;
    setApplying(true);
    setPanelError('');
    try {
      const selectedPlan =
        analysis.plans.find((p) => p.id === selectedPlanId) || analysis.recommendedPlan;

      // Always commit against the real backend with independent revalidation
      const res = await applyRecoveryPlan({
        planId: selectedPlan?.id,
        newDisruptions:
          mode === 'simulation' && simState?.pendingDisruptions?.length
            ? [...simState.pendingDisruptions, ...(analysis.newDisruptions || [])]
            : analysis.newDisruptions,
        rawInput: inputText,
        selectedPlan,
      });

      setLiveState(res.state);
      setMode('live');
      setSimState(null);
      setInputText('');
      clearProposal();
      setBannerNotice(
        selectedPlan?.hasUnresolved
          ? 'Timetable updated. Unresolved session flagged for follow-up.'
          : 'Recovery plan verified and applied to the live timetable.'
      );
      setTimeout(() => setBannerNotice(''), 4500);
    } catch (err) {
      setPanelError(err.message || 'Could not apply plan.');
    } finally {
      setApplying(false);
    }
  };

  const handleRunScenario = async (scenario) => {
    setPanelError('');
    clearProposal();

    if (scenario.mode === 'direct') {
      setInputText(scenario.prompt);
      await runAnalysis(scenario.prompt);
      return;
    }

    if (scenario.mode === 'stress_test') {
      setInputText(scenario.prompt);
      await runAnalysis(scenario.prompt, null, { autoStressTest: true });
      return;
    }

    if (scenario.mode === 'simulation_sequence') {
      // Establish prerequisite step inside an isolated What-If simulation using real engine calls
      setAnalyzing(true);
      try {
        const cloned = structuredClone(liveState);
        // Step 1: Analyze Patil on leave after 11 against cloned original/live state
        const step1 = await analyzeDisruption(scenario.steps[0], cloned);
        const step1Plan = step1.analysis?.recommendedPlan;
        if (!step1Plan) throw new Error('Could not prepare prerequisite scenario step.');

        const afterStep1 = {
          ...cloned,
          currentTimetable: step1Plan.proposedTimetable,
          activeDisruptions: step1.analysis.allDisruptions,
          pendingDisruptions: step1.analysis.newDisruptions,
        };

        setMode('simulation');
        setSimState(afterStep1);
        setInputText(scenario.steps[1]);

        // Step 2: Analyze Joshi unavailable between 11 and 12 on top of Step 1's approved fix
        const step2 = await analyzeDisruption(scenario.steps[1], afterStep1);
        setParsedResult(step2.parsed);
        setAnalysis(step2.analysis);
        setSelectedPlanId(step2.analysis?.recommendedPlan?.id || null);
      } catch (err) {
        setPanelError(err.message || 'Could not run consecutive scenario.');
      } finally {
        setAnalyzing(false);
      }
    }
  };

  const handleUndo = async () => {
    setUndoing(true);
    setUndoError('');
    try {
      const res = await undoLastChange();
      setLiveState(res.state);
      clearProposal();
      setBannerNotice(`Undid: ${res.undoneSummary}`);
      setTimeout(() => setBannerNotice(''), 3500);
    } catch (err) {
      setUndoError(err.message || 'Unable to safely undo this change.');
    } finally {
      setUndoing(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await resetDemoWorkspace();
      setLiveState(res.state);
      setMode('live');
      setSimState(null);
      setInputText('');
      clearProposal();
      setUndoError('');
      setResetModalOpen(false);
      setBannerNotice('Demo reset to the official timetable.');
      setTimeout(() => setBannerNotice(''), 3000);
    } catch (err) {
      setPanelError(err.message || 'Unable to reset workspace.');
    } finally {
      setResetting(false);
    }
  };

  const affectedIds = useMemo(() => {
    if (!analysis?.affectedLectures) return new Set();
    return new Set(analysis.affectedLectures.map((l) => l.id));
  }, [analysis]);

  const selectedPlan = useMemo(() => {
    if (!analysis?.plans?.length) return null;
    return analysis.plans.find((p) => p.id === selectedPlanId) || analysis.recommendedPlan;
  }, [analysis, selectedPlanId]);

  const stats = useMemo(() => {
    const tt = activeState?.currentTimetable || [];
    return {
      scheduled: tt.length,
      affected: affectedIds.size,
      recovered: tt.filter((l) => l.status === 'recovered').length,
      unresolved: tt.filter((l) => l.status === 'unresolved').length,
    };
  }, [activeState, affectedIds]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Loading ClassRescue workspace...
        </div>
      </div>
    );
  }

  if (loadError || !activeState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-7 w-7 text-amber-500" />
          <h1 className="mt-3 text-base font-semibold text-slate-900">Unable to load workspace</h1>
          <p className="mt-1 text-xs text-slate-500">{loadError || 'Server did not respond.'}</p>
          <button
            type="button"
            onClick={fetchInitial}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <TopNav
        mode={mode}
        onModeChange={handleModeChange}
        historyCount={liveState?.recoveryHistory?.length || 0}
        onOpenHistory={() => {
          setUndoError('');
          setHistoryOpen(true);
        }}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
        onRequestReset={() => setResetModalOpen(true)}
        systemStatus={systemStatus}
      />

      {/* What-If Simulation Banner */}
      {mode === 'simulation' && (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-900">
              <FlaskConical className="h-4 w-4 text-amber-600" />
              <span>You&apos;re exploring a scenario. Your live timetable is unchanged.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardSimulation}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                Discard simulation
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('live')}
                className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-amber-900 underline-offset-2 hover:underline"
              >
                Return to live
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Today&apos;s timetable
            </h1>
            <p className="mt-0.5 text-[13px] text-slate-500">
              Report disruptions in plain English, compare verified replacements, and update the schedule safely.
            </p>
          </div>
          {bannerNotice && (
            <div className="animate-fade-in inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {bannerNotice}
            </div>
          )}
        </div>

        {/* Summary Row */}
        <SummaryRow
          scheduled={stats.scheduled}
          affected={stats.affected}
          recovered={stats.recovered}
          unresolved={stats.unresolved}
        />

        {/* Active Disruptions Strip (when any exist) */}
        {activeState.activeDisruptions?.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Active constraints:
            </span>
            {activeState.activeDisruptions.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/80 px-2.5 py-0.5 text-[11px] font-medium text-amber-900"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {d.resourceType === 'room' ? formatRoomDisplay(d.resourceName) : `Prof. ${d.resourceName}`}{' '}
                ({formatRangeShort(d.startMin, d.endMin)})
              </span>
            ))}
          </div>
        )}

        {/* Two-column workspace */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.85fr)]">
          {/* Left: Timetable + Latest Notices */}
          <section className="space-y-4">
            <TimetableGrid
              timetable={activeState.currentTimetable}
              originalTimetable={activeState.originalTimetable}
              affectedIds={affectedIds}
              proposedPlan={selectedPlan}
            />

            {mode === 'live' && liveState.notices?.length > 0 && (
              <StudentNoticeCard
                notices={liveState.notices}
                onOpenHistory={() => setHistoryOpen(true)}
              />
            )}
          </section>

          {/* Right: Disruption Command Center */}
          <aside className="lg:sticky lg:top-[76px]">
            <DisruptionPanel
              inputText={inputText}
              onInputChange={setInputText}
              onSubmit={(text) => runAnalysis(text)}
              analyzing={analyzing}
              error={panelError}
              parsedResult={parsedResult}
              analysis={analysis}
              selectedPlanId={selectedPlanId}
              onSelectPlan={handleSelectPlan}
              onRunStressTest={handleRunStressTest}
              stressTestResult={stressTestResult}
              stressTesting={stressTesting}
              onApply={handleApply}
              applying={applying}
              onClearProposal={clearProposal}
              onSelectClarification={(prompt) => {
                setInputText(prompt);
                runAnalysis(prompt);
              }}
              onRunScenario={handleRunScenario}
              isSimulation={mode === 'simulation'}
            />
          </aside>
        </div>
      </main>

      {/* Slide-over Activity & Notices Drawer */}
      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={liveState.recoveryHistory || []}
        notices={liveState.notices || []}
        onUndo={handleUndo}
        undoing={undoing}
        undoError={undoError}
      />

      {/* How It Works Modal */}
      <HowItWorksModal open={howItWorksOpen} onClose={() => setHowItWorksOpen(false)} />

      {/* Reset Confirmation Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => !resetting && setResetModalOpen(false)}
            aria-hidden="true"
          />
          <div className="animate-fade-in relative w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                <RotateCcw className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Reset demo timetable?</h3>
                <p className="mt-1 text-xs text-slate-500">
                  This restores the official 4-lecture timetable and clears active disruptions,
                  history, and generated notices for your session.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                disabled={resetting}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {resetting && <Loader2 className="h-3 w-3 animate-spin" />}
                Reset timetable
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
