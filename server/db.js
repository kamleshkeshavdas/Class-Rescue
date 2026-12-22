import mongoose from 'mongoose';

let dbStatus = {
  connected: false,
  mode: 'demo', // 'mongodb' | 'demo'
  reason: 'MONGODB_URI not configured',
};

const WorkspaceSchema = new mongoose.Schema(
  {
    workspaceId: { type: String, required: true, unique: true, index: true },
    originalTimetable: { type: Array, required: true },
    currentTimetable: { type: Array, required: true },
    activeDisruptions: { type: Array, default: [] },
    approvedChanges: { type: Array, default: [] },
    recoveryHistory: { type: Array, default: [] },
    notices: { type: Array, default: [] },
    updatedAt: { type: String, required: true },
  },
  { minimize: false }
);

export const WorkspaceModel =
  mongoose.models.Workspace || mongoose.model('Workspace', WorkspaceSchema);

export async function connectDatabase() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    dbStatus = {
      connected: false,
      mode: 'demo',
      reason: 'MONGODB_URI not configured — using demo persistence',
    };
    return dbStatus;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
      connectTimeoutMS: 3000,
    });
    dbStatus = {
      connected: true,
      mode: 'mongodb',
      reason: 'Connected to MongoDB',
    };
    console.log('[ClassRescue] Connected to MongoDB.');
  } catch (err) {
    dbStatus = {
      connected: false,
      mode: 'demo',
      reason: 'MongoDB unavailable — using demo persistence',
    };
    console.warn(`[ClassRescue] MongoDB connection failed (${err.message}). Continuing in demo persistence mode.`);
  }

  mongoose.connection.on('disconnected', () => {
    if (dbStatus.connected) {
      dbStatus = {
        connected: false,
        mode: 'demo',
        reason: 'MongoDB disconnected — using demo persistence',
      };
    }
  });

  return dbStatus;
}

export function getDatabaseStatus() {
  return { ...dbStatus };
}
