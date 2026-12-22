import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { getDatasetMetadata, cloneTimetable } from '../shared/officialData.js';
import {
  computeRecoveryPlans,
  runStressTest,
  generateNoticesForChanges,
  evaluateSafeUndo,
  normalizeDisruptions,
} from '../shared/scheduler.js';
import { validateTimetable } from '../shared/validator.js';
import { connectDatabase, getDatabaseStatus } from './db.js';
import { getOrCreateWorkspace, saveWorkspace, resetWorkspace } from './workspaceStore.js';
import { parseDisruptionInput, getParserStatus } from './llmParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const app = express();
app.use(express.json({ limit: '512kb' }));

function getWorkspaceId(req) {
  return req.headers['x-workspace-id'] || req.query.workspaceId || 'default-demo';
}

// --- API Routes ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ClassRescue',
    timestamp: new Date().toISOString(),
    database: getDatabaseStatus(),
    parser: getParserStatus(),
  });
});

app.get('/api/workspace', async (req, res) => {
  try {
    const state = await getOrCreateWorkspace(getWorkspaceId(req));
    const validation = validateTimetable(
      state.currentTimetable,
      state.activeDisruptions,
      state.originalTimetable
    );
    res.json({
      state,
      validation,
      metadata: getDatasetMetadata(),
      system: {
        database: getDatabaseStatus(),
        parser: getParserStatus(),
      },
    });
  } catch (err) {
    console.error('[ClassRescue] GET /api/workspace error:', err.message);
    res.status(500).json({ error: 'Unable to load workspace state.' });
  }
});

// Restore client-cached state in demo persistence mode after server restart
app.post('/api/workspace/hydrate', async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const incoming = req.body?.state;
    if (!incoming || !Array.isArray(incoming.currentTimetable) || !Array.isArray(incoming.originalTimetable)) {
      return res.status(400).json({ error: 'Invalid workspace payload.' });
    }
    const saved = await saveWorkspace(workspaceId, incoming);
    res.json({ ok: true, state: saved });
  } catch (err) {
    console.error('[ClassRescue] POST /api/workspace/hydrate error:', err.message);
    res.status(500).json({ error: 'Unable to restore workspace state.' });
  }
});

app.post('/api/workspace/reset', async (req, res) => {
  try {
    const state = await resetWorkspace(getWorkspaceId(req));
    const validation = validateTimetable(
      state.currentTimetable,
      state.activeDisruptions,
      state.originalTimetable
    );
    res.json({ state, validation });
  } catch (err) {
    console.error('[ClassRescue] POST /api/workspace/reset error:', err.message);
    res.status(500).json({ error: 'Unable to reset workspace.' });
  }
});

app.post('/api/disruptions/analyze', async (req, res) => {
  try {
    const { message, simulationState } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        error: 'Please enter a disruption description.',
      });
    }

    const parsed = await parseDisruptionInput(message.trim());
    if (!parsed.ok) {
      return res.json({
        ok: false,
        parsed,
        analysis: null,
      });
    }

    const baseState =
      simulationState && Array.isArray(simulationState.currentTimetable)
        ? simulationState
        : await getOrCreateWorkspace(getWorkspaceId(req));

    const analysis = computeRecoveryPlans({
      currentTimetable: baseState.currentTimetable,
      activeDisruptions: baseState.activeDisruptions || [],
      newDisruptions: parsed.disruptions,
      originalTimetable: baseState.originalTimetable,
    });

    res.json({
      ok: true,
      parsed,
      analysis,
      baseUpdatedAt: baseState.updatedAt,
    });
  } catch (err) {
    console.error('[ClassRescue] POST /api/disruptions/analyze error:', err.message);
    res.status(500).json({ error: 'Unable to analyze disruption right now. Please try again.' });
  }
});

app.post('/api/disruptions/stress-test', async (req, res) => {
  try {
    const { target, newDisruptions = [], simulationState } = req.body || {};
    if (!target || !target.resourceType || !target.resourceName) {
      return res.status(400).json({ error: 'Missing stress-test target resource.' });
    }

    const baseState =
      simulationState && Array.isArray(simulationState.currentTimetable)
        ? simulationState
        : await getOrCreateWorkspace(getWorkspaceId(req));

    const result = runStressTest({
      currentTimetable: baseState.currentTimetable,
      activeDisruptions: baseState.activeDisruptions || [],
      newDisruptions,
      target,
      originalTimetable: baseState.originalTimetable,
    });

    res.json({ ok: true, stressTest: result });
  } catch (err) {
    console.error('[ClassRescue] POST /api/disruptions/stress-test error:', err.message);
    res.status(500).json({ error: 'Unable to run stress test.' });
  }
});

app.post('/api/disruptions/apply', async (req, res) => {
  try {
    const { planId, newDisruptions = [], rawInput = '', selectedPlan } = req.body || {};
    const workspaceId = getWorkspaceId(req);
    const currentState = await getOrCreateWorkspace(workspaceId);

    if (!Array.isArray(newDisruptions) || newDisruptions.length === 0) {
      return res.status(400).json({ error: 'No disruptions provided to apply.' });
    }

    // Recompute & independently revalidate against the latest live state to guard against stale proposals
    const freshAnalysis = computeRecoveryPlans({
      currentTimetable: currentState.currentTimetable,
      activeDisruptions: currentState.activeDisruptions || [],
      newDisruptions,
      originalTimetable: currentState.originalTimetable,
    });

    // Record disruption even if no lecture is currently affected
    if (!freshAnalysis.hasAffectedLectures) {
      const updatedDisruptions = normalizeDisruptions([
        ...(currentState.activeDisruptions || []),
        ...newDisruptions,
      ]);
      const nextState = await saveWorkspace(workspaceId, {
        ...currentState,
        activeDisruptions: updatedDisruptions,
        recoveryHistory: [
          ...(currentState.recoveryHistory || []),
          {
            id: `H-${Date.now()}`,
            timestamp: new Date().toISOString(),
            rawInput: rawInput || newDisruptions[0]?.rawInput || '',
            disruptions: newDisruptions,
            previousTimetable: cloneTimetable(currentState.currentTimetable),
            previousDisruptions: currentState.activeDisruptions || [],
            changes: [],
            summary: 'No scheduled classes were affected; disruption recorded for future checks.',
          },
        ],
      });
      return res.json({
        ok: true,
        state: nextState,
        validation: validateTimetable(nextState.currentTimetable, nextState.activeDisruptions, nextState.originalTimetable),
        newNotices: [],
      });
    }

    // Match chosen plan by ID or by label/signature from fresh server computation
    let chosenPlan = freshAnalysis.plans.find((p) => p.id === planId);
    if (!chosenPlan && selectedPlan?.assignments) {
      const sig = JSON.stringify(selectedPlan.assignments.map((a) => `${a.lectureId}:${a.startMin}:${a.faculty}:${a.room}:${a.status}`));
      chosenPlan = freshAnalysis.plans.find(
        (p) => JSON.stringify(p.assignments.map((a) => `${a.lectureId}:${a.startMin}:${a.faculty}:${a.room}:${a.status}`)) === sig
      );
    }
    if (!chosenPlan) {
      chosenPlan = freshAnalysis.recommendedPlan;
    }

    if (!chosenPlan) {
      return res.status(409).json({
        error: 'The proposed plan is no longer valid against the current timetable. Please re-analyze.',
      });
    }

    const independentValidation = validateTimetable(
      chosenPlan.proposedTimetable,
      freshAnalysis.allDisruptions,
      currentState.originalTimetable
    );

    if (!independentValidation.valid) {
      return res.status(409).json({
        error: 'Independent clash validation rejected this plan.',
        violations: independentValidation.violations,
      });
    }

    const newNotices = generateNoticesForChanges(chosenPlan.changes);
    const historyEntry = {
      id: `H-${Date.now()}`,
      timestamp: new Date().toISOString(),
      rawInput: rawInput || newDisruptions[0]?.rawInput || '',
      disruptions: newDisruptions,
      previousTimetable: cloneTimetable(currentState.currentTimetable),
      previousDisruptions: currentState.activeDisruptions || [],
      changes: chosenPlan.changes,
      summary: chosenPlan.label,
      invalidatedPreviousFixes: freshAnalysis.invalidatedPreviousFixes,
    };

    const nextState = await saveWorkspace(workspaceId, {
      ...currentState,
      currentTimetable: cloneTimetable(chosenPlan.proposedTimetable),
      activeDisruptions: freshAnalysis.allDisruptions,
      approvedChanges: [...(currentState.approvedChanges || []), ...chosenPlan.changes],
      recoveryHistory: [...(currentState.recoveryHistory || []), historyEntry],
      notices: [...newNotices, ...(currentState.notices || [])],
    });

    res.json({
      ok: true,
      state: nextState,
      validation: independentValidation,
      newNotices,
    });
  } catch (err) {
    console.error('[ClassRescue] POST /api/disruptions/apply error:', err.message);
    res.status(500).json({ error: 'Unable to apply recovery plan.' });
  }
});

app.post('/api/workspace/undo', async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const currentState = await getOrCreateWorkspace(workspaceId);
    const result = evaluateSafeUndo(currentState);

    if (!result.allowed) {
      return res.status(409).json({
        ok: false,
        reason: result.reason,
        violations: result.violations || [],
      });
    }

    const updatedHistory = currentState.recoveryHistory.slice(0, -1);
    const nextState = await saveWorkspace(workspaceId, {
      ...currentState,
      currentTimetable: result.restoredTimetable,
      activeDisruptions: result.restoredDisruptions,
      recoveryHistory: updatedHistory,
    });

    res.json({
      ok: true,
      state: nextState,
      validation: validateTimetable(nextState.currentTimetable, nextState.activeDisruptions, nextState.originalTimetable),
      undoneSummary: result.undoneEntry.summary,
    });
  } catch (err) {
    console.error('[ClassRescue] POST /api/workspace/undo error:', err.message);
    res.status(500).json({ error: 'Unable to undo last change.' });
  }
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve static production React build when available
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  await connectDatabase();
  const server = app.listen(PORT, '0.0.0.0', (err) => {
    if (err) {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `[ClassRescue] Port ${PORT} is already in use. Stop the existing process or set a different PORT.`
        );
      } else {
        console.error(`[ClassRescue] Failed to start server: ${err.message}`);
      }
      process.exit(1);
    }
    console.log(`[ClassRescue] Server listening on http://localhost:${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[ClassRescue] Port ${PORT} is already in use. Stop the existing process or set a different PORT.`
      );
    } else {
      console.error(`[ClassRescue] Server error: ${err.message}`);
    }
    process.exit(1);
  });
}

start();
