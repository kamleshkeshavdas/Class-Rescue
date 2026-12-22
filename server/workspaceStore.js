import { createInitialWorkspaceState } from '../shared/officialData.js';
import { getDatabaseStatus, WorkspaceModel } from './db.js';

const memoryStore = new Map();

function sanitizeWorkspaceId(raw) {
  const id = String(raw || 'default-demo').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return id || 'default-demo';
}

export async function getOrCreateWorkspace(rawId) {
  const workspaceId = sanitizeWorkspaceId(rawId);
  const db = getDatabaseStatus();

  if (db.connected) {
    try {
      let doc = await WorkspaceModel.findOne({ workspaceId }).lean();
      if (!doc) {
        const fresh = createInitialWorkspaceState(workspaceId);
        await WorkspaceModel.create(fresh);
        return fresh;
      }
      const { _id, __v, ...rest } = doc;
      return rest;
    } catch (err) {
      console.warn(`[ClassRescue] Mongo read fallback for ${workspaceId}: ${err.message}`);
    }
  }

  if (!memoryStore.has(workspaceId)) {
    memoryStore.set(workspaceId, createInitialWorkspaceState(workspaceId));
  }
  return structuredClone(memoryStore.get(workspaceId));
}

export async function saveWorkspace(rawId, state) {
  const workspaceId = sanitizeWorkspaceId(rawId);
  const payload = {
    ...state,
    workspaceId,
    updatedAt: new Date().toISOString(),
  };

  memoryStore.set(workspaceId, structuredClone(payload));

  const db = getDatabaseStatus();
  if (db.connected) {
    try {
      await WorkspaceModel.findOneAndUpdate(
        { workspaceId },
        { $set: payload },
        { upsert: true, new: true }
      );
    } catch (err) {
      console.warn(`[ClassRescue] Mongo write fallback for ${workspaceId}: ${err.message}`);
    }
  }

  return payload;
}

export async function resetWorkspace(rawId) {
  const workspaceId = sanitizeWorkspaceId(rawId);
  const fresh = createInitialWorkspaceState(workspaceId);
  return saveWorkspace(workspaceId, fresh);
}
