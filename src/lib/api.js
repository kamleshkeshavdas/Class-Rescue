/**
 * Relative /api client with per-browser workspace isolation and localStorage mirror
 * so each judge has an independent demo session that survives browser refreshes.
 */

const WORKSPACE_ID_KEY = 'classrescue_workspace_id_v1';
const STATE_CACHE_KEY = 'classrescue_workspace_state_v1';

export function getOrCreateWorkspaceId() {
  try {
    let id = localStorage.getItem(WORKSPACE_ID_KEY);
    if (!id) {
      const rand =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
          : Math.random().toString(36).slice(2, 14);
      id = `ws_${rand}`;
      localStorage.setItem(WORKSPACE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'ws_default_session';
  }
}

function saveLocalCache(state) {
  try {
    if (state) localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

function readLocalCache() {
  try {
    const raw = localStorage.getItem(STATE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearLocalCache() {
  try {
    localStorage.removeItem(STATE_CACHE_KEY);
  } catch {
    // Ignore
  }
}

async function apiFetch(path, options = {}) {
  const workspaceId = getOrCreateWorkspaceId();
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Workspace-Id': workspaceId,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.reason || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function loadWorkspace() {
  const data = await apiFetch('/api/workspace');
  const cached = readLocalCache();

  // If the server is in ephemeral demo mode (e.g., after a restart) and we have a richer cached state
  // for this exact workspaceId, hydrate the server so browser refresh preserves progress.
  if (
    data.system?.database?.mode === 'demo' &&
    data.state.recoveryHistory.length === 0 &&
    data.state.activeDisruptions.length === 0 &&
    cached &&
    cached.workspaceId === data.state.workspaceId &&
    (cached.recoveryHistory?.length > 0 || cached.activeDisruptions?.length > 0)
  ) {
    await apiFetch('/api/workspace/hydrate', {
      method: 'POST',
      body: JSON.stringify({ state: cached }),
    }).catch(() => {});
    const refreshed = await apiFetch('/api/workspace');
    saveLocalCache(refreshed.state);
    return refreshed;
  }

  saveLocalCache(data.state);
  return data;
}

export async function analyzeDisruption(message, simulationState = null) {
  return apiFetch('/api/disruptions/analyze', {
    method: 'POST',
    body: JSON.stringify({ message, simulationState }),
  });
}

export async function stressTestPlan(target, newDisruptions = [], simulationState = null) {
  return apiFetch('/api/disruptions/stress-test', {
    method: 'POST',
    body: JSON.stringify({ target, newDisruptions, simulationState }),
  });
}

export async function applyRecoveryPlan({ planId, newDisruptions, rawInput, selectedPlan }) {
  const data = await apiFetch('/api/disruptions/apply', {
    method: 'POST',
    body: JSON.stringify({ planId, newDisruptions, rawInput, selectedPlan }),
  });
  saveLocalCache(data.state);
  return data;
}

export async function undoLastChange() {
  const data = await apiFetch('/api/workspace/undo', {
    method: 'POST',
  });
  saveLocalCache(data.state);
  return data;
}

export async function resetDemoWorkspace() {
  clearLocalCache();
  const data = await apiFetch('/api/workspace/reset', {
    method: 'POST',
  });
  saveLocalCache(data.state);
  return data;
}
