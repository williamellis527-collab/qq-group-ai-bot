import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function resolveDataDirectory() {
  if (process.env.BOT_DATA_DIR) return path.resolve(process.env.BOT_DATA_DIR);
  if (process.env.RAILWAY_ENVIRONMENT) return '/data';
  return path.resolve(process.cwd(), 'data');
}

const dataDirectory = resolveDataDirectory();
const dataFile = path.join(dataDirectory, 'bot-memory.json');
const SUPABASE_STATE_ID = '11111111-1111-4111-8111-111111111111';
let pendingSnapshot = null;
let saveTimer = null;
let remoteSaveQueue = Promise.resolve();

function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

function localLoad(logger) {
  try {
    mkdirSync(dataDirectory, { recursive: true });
    if (!existsSync(dataFile)) return {};
    const parsed = JSON.parse(readFileSync(dataFile, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    logger?.warn({ err: error, dataDirectory }, 'Could not load local bot memory');
    return {};
  }
}

function localSave(snapshot, logger) {
  const tempFile = `${dataFile}.${process.pid}.tmp`;
  try {
    mkdirSync(dataDirectory, { recursive: true });
    writeFileSync(tempFile, JSON.stringify(snapshot), 'utf8');
    renameSync(tempFile, dataFile);
    return true;
  } catch (error) {
    logger?.error({ err: error, dataDirectory }, 'Could not save local bot memory');
    return false;
  }
}

async function remoteLoad(logger) {
  const config = supabaseConfig();
  if (!config) return null;
  const endpoint = `${config.url}/rest/v1/bot_settings?id=eq.${SUPABASE_STATE_ID}&select=setting_value`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Supabase read failed (${response.status}): ${detail}`);
  }
  const rows = await response.json();
  const value = rows?.[0]?.setting_value;
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  return null;
}

async function remoteSave(snapshot, logger) {
  const config = supabaseConfig();
  if (!config) return false;
  const response = await fetch(`${config.url}/rest/v1/bot_settings?on_conflict=id`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify({
      id: SUPABASE_STATE_ID,
      platform: 'qq',
      group_id: '*',
      setting_key: 'bot_state_v1',
      setting_value: snapshot,
      description: 'QQ bot persistent state snapshot'
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Supabase write failed (${response.status}): ${detail}`);
  }
  return true;
}

export async function loadBotState(logger) {
  try {
    const remote = await remoteLoad(logger);
    if (remote) {
      logger?.info('Persistent bot memory loaded from Supabase');
      return remote;
    }
  } catch (error) {
    logger?.warn({ err: error }, 'Supabase memory unavailable; trying local fallback');
  }

  const local = localLoad(logger);
  if (Object.keys(local).length) {
    logger?.info('Loaded existing local bot memory; it will be migrated to Supabase on next save');
    return local;
  }
  return {};
}

export function saveBotState(state, logger) {
  const snapshot = {
    version: 1,
    savedAt: new Date().toISOString(),
    conversations: [...state.conversations.entries()],
    seenGroupMembers: [...state.seenGroupMembers.entries()].map(([groupId, members]) => [groupId, [...members.entries()]]),
    groupScores: [...state.groupScores.entries()],
    rpgPlayers: [...(state.rpgPlayers || new Map()).entries()],
    dailyCheckins: [...state.dailyCheckins.entries()],
    groupModerationSettings: [...state.groupModerationSettings.entries()],
    userMemories: [...state.userMemories.entries()],
    memorySettings: [...(state.memorySettings || new Map()).entries()],
    personalityProfiles: [...(state.personalityProfiles || new Map()).entries()],
    holidayGreetingsSent: [...state.holidayGreetingsSent.entries()],
    userNicknames: [...(state.userNicknames || new Map()).entries()],
    groupRules: [...(state.groupRules || new Map()).entries()],
    groupActivityStats: [...(state.groupActivityStats || new Map()).entries()]
  };

  localSave(snapshot, logger);
  pendingSnapshot = snapshot;
  if (!supabaseConfig()) return Promise.resolve(false);

  if (saveTimer) clearTimeout(saveTimer);
  return new Promise(resolve => {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const latest = pendingSnapshot;
      pendingSnapshot = null;
      remoteSaveQueue = remoteSaveQueue
        .catch(() => false)
        .then(() => remoteSave(latest, logger))
        .catch(error => {
          logger?.error({ err: error }, 'Could not save persistent bot memory to Supabase');
          return false;
        });
      remoteSaveQueue.then(resolve);
    }, 1200);
    saveTimer.unref?.();
  });
}
