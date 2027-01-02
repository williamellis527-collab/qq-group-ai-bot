import { recordMonitorError } from './health-monitor.js';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function resolveDataDirectory() {
  if (process.env.BOT_DATA_DIR) return path.resolve(process.env.BOT_DATA_DIR);
  if (process.env.RAILWAY_ENVIRONMENT) return '/data';
  return path.resolve(process.cwd(), 'data');
}

const dataDirectory = resolveDataDirectory();
const dataFile = path.join(dataDirectory, 'bot-memory.json');
const LEGACY_STATE_ID = '11111111-1111-4111-8111-111111111111';
const STATE_FIELDS = [
  'conversations', 'groupRecentMessages', 'lastConversationActivity',
  'seenGroupMembers', 'groupScores', 'rpgPlayers', 'dailyCheckins',
  'groupModerationSettings', 'groupSilenceUntil', 'userMemories', 'memorySettings',
  'personalityProfiles', 'holidayGreetingsSent', 'userNicknames',
  'groupRules', 'groupActivityStats'
];

let pendingSnapshot = null;
let saveTimer = null;
let saveWaiters = [];
let remoteSaveQueue = Promise.resolve();
let stateReady = false;
let remoteHealthy = false;
let lastLoadAt = null;
let lastSaveAt = null;
let lastError = null;
let lastLocalSaveAt = null;

function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

function deterministicUuid(value) {
  const hex = createHash('sha256').update('qq-bot-state:' + value).digest('hex').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const raw = hex.join('');
  return raw.slice(0, 8) + '-' + raw.slice(8, 12) + '-' + raw.slice(12, 16) + '-' + raw.slice(16, 20) + '-' + raw.slice(20);
}

function safeError(error) {
  return String(error?.message || error || 'Unknown error')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(api[_-]?key|secret|token)(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[REDACTED]')
    .slice(0, 300);
}

function localLoad(logger) {
  try {
    mkdirSync(dataDirectory, { recursive: true });
    if (!existsSync(dataFile)) return {};
    const parsed = JSON.parse(readFileSync(dataFile, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    logger?.warn({ error: safeError(error) }, 'Could not load local bot memory');
    return {};
  }
}

function localSave(snapshot, logger) {
  const tempFile = dataFile + '.' + process.pid + '.tmp';
  try {
    mkdirSync(dataDirectory, { recursive: true });
    writeFileSync(tempFile, JSON.stringify(snapshot), 'utf8');
    renameSync(tempFile, dataFile);
    lastLocalSaveAt = new Date().toISOString();
    return true;
  } catch (error) {
    logger?.error({ error: safeError(error) }, 'Could not save local bot memory');
    lastError = safeError(error);
    return false;
  }
}

async function remoteLoad(logger) {
  const config = supabaseConfig();
  if (!config) return null;
  const query = new URLSearchParams({
    platform: 'eq.qq',
    group_id: 'eq.*',
    setting_key: 'like.bot_state%',
    select: 'setting_key,setting_value,updated_at',
    limit: '50'
  });
  const response = await fetch(config.url + '/rest/v1/bot_settings?' + query, {
    headers: {
      apikey: config.key,
      Authorization: 'Bearer ' + config.key,
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const detail = safeError(await response.text());
    throw new Error('Supabase read failed (' + response.status + '): ' + detail);
  }

  const rows = await response.json();
  const byKey = new Map((Array.isArray(rows) ? rows : []).map(row => [row.setting_key, row.setting_value]));
  const meta = byKey.get('bot_state_v2:meta');

  if (meta && typeof meta === 'object') {
    const fields = Array.isArray(meta.fields) ? meta.fields : STATE_FIELDS;
    const snapshot = { version: 2, savedAt: meta.savedAt || null };
    for (const field of fields) {
      const key = 'bot_state_v2:' + field;
      if (!byKey.has(key)) throw new Error('Supabase state is incomplete: missing ' + field);
      snapshot[field] = byKey.get(key);
    }
    logger?.info({ fields: fields.length, savedAt: snapshot.savedAt }, 'Loaded durable bot state from Supabase');
    return snapshot;
  }

  const legacy = byKey.get('bot_state_v1');
  if (legacy?.migratedTo === 'bot_state_v2') throw new Error('Supabase state manifest is missing after migration');
  if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
    logger?.info('Loaded legacy bot snapshot; it will be split into durable domain records on the next save');
    return legacy;
  }

  logger?.info('No existing bot state found in Supabase; starting with an empty state');
  return {};
}

function seenMemberRows(entries) {
  const rows = [];
  for (const [groupId, members] of entries || []) {
    if (!groupId || !Array.isArray(members)) continue;
    for (const [memberId, member] of members) {
      if (!memberId || !member || typeof member !== 'object') continue;
      const seenAt = Number(member.seenAt);
      rows.push({
        id: deterministicUuid('seen-group-member:' + groupId + ':' + memberId),
        platform: 'qq',
        group_id: String(groupId),
        member_id: String(memberId),
        nickname: String(member.displayName || '').slice(0, 128) || null,
        avatar_url: typeof member.avatarUrl === 'string' && /^https?:\/\//i.test(member.avatarUrl) ? member.avatarUrl : null,
        last_seen_at: Number.isFinite(seenAt) && seenAt > 0 ? new Date(seenAt).toISOString() : new Date().toISOString()
      });
    }
  }
  return rows;
}

async function remoteUpsertSeenMembers(entries, logger) {
  const config = supabaseConfig();
  if (!config) return false;
  const rows = seenMemberRows(entries);
  for (let offset = 0; offset < rows.length; offset += 500) {
    const response = await fetch(config.url + '/rest/v1/group_members?on_conflict=platform,group_id,member_id', {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: 'Bearer ' + config.key,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(rows.slice(offset, offset + 500)),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      const detail = safeError(await response.text());
      throw new Error('Supabase group member write failed (' + response.status + '): ' + detail);
    }
  }
  if (rows.length) logger?.info({ records: rows.length }, 'Synchronized observed group members to durable member table');
  return true;
}

async function remoteLoadSeenMembers(logger) {
  const config = supabaseConfig();
  if (!config) return [];
  const allRows = [];
  for (let offset = 0; ; offset += 1000) {
    const query = new URLSearchParams({
      platform: 'eq.qq',
      select: 'group_id,member_id,nickname,avatar_url,last_seen_at',
      order: 'group_id.asc,member_id.asc',
      limit: '1000',
      offset: String(offset)
    });
    const response = await fetch(config.url + '/rest/v1/group_members?' + query, {
      headers: {
        apikey: config.key,
        Authorization: 'Bearer ' + config.key,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      const detail = safeError(await response.text());
      throw new Error('Supabase group member read failed (' + response.status + '): ' + detail);
    }
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error('Supabase group member read returned an invalid response');
    allRows.push(...page);
    if (page.length < 1000) break;
  }
  const groups = new Map();
  for (const row of allRows) {
    if (!row.group_id || !row.member_id) continue;
    let members = groups.get(row.group_id);
    if (!members) {
      members = new Map();
      groups.set(row.group_id, members);
    }
    const at = Date.parse(row.last_seen_at || '');
    members.set(row.member_id, {
      displayName: row.nickname || '群友（昵称暂不可见）',
      avatarUrl: row.avatar_url || undefined,
      seenAt: Number.isFinite(at) ? at : Date.now()
    });
  }
  logger?.info({ groups: groups.size, members: allRows.length }, 'Loaded permanently observed group members from Supabase');
  return [...groups.entries()].map(([groupId, members]) => [groupId, [...members.entries()]]);
}

export async function saveSeenGroupMember(groupId, memberId, member, logger) {
  const config = supabaseConfig();
  if (!config || !groupId || !memberId) return false;
  try {
    await remoteUpsertSeenMembers([[String(groupId), [[String(memberId), member]]]], logger);
    return true;
  } catch (error) {
    recordMonitorError('persistence', error, logger);
    logger?.error({ error: safeError(error) }, 'Could not persist observed group member');
    return false;
  }
}

async function remoteSave(snapshot, logger) {
  const config = supabaseConfig();
  if (!config) return false;
  const savedAt = new Date().toISOString();
  const rows = STATE_FIELDS.map(field => ({
    id: deterministicUuid(field),
    platform: 'qq',
    group_id: '*',
    setting_key: 'bot_state_v2:' + field,
    setting_value: snapshot[field] ?? [],
    description: 'QQ bot durable state: ' + field
  }));
  rows.push({
    id: LEGACY_STATE_ID,
    platform: 'qq',
    group_id: '*',
    setting_key: 'bot_state_v1',
    setting_value: { migratedTo: 'bot_state_v2', retiredAt: savedAt },
    description: 'Legacy snapshot retired after migration to durable domain records'
  });
  rows.push({
    id: deterministicUuid('meta'),
    platform: 'qq',
    group_id: '*',
    setting_key: 'bot_state_v2:meta',
    setting_value: { version: 2, savedAt, fields: STATE_FIELDS },
    description: 'QQ bot durable state manifest'
  });

  const response = await fetch(config.url + '/rest/v1/bot_settings?on_conflict=id', {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: 'Bearer ' + config.key,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(rows),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    const detail = safeError(await response.text());
    throw new Error('Supabase write failed (' + response.status + '): ' + detail);
  }
  lastSaveAt = savedAt;
  lastError = null;
  remoteHealthy = true;
  logger?.debug({ records: rows.length }, 'Durable bot state saved to Supabase');
  return true;
}

async function saveRemoteWithRetry(snapshot, logger) {
  let error;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await remoteSave(snapshot, logger);
    } catch (err) {
      error = err;
      lastError = safeError(err);
      remoteHealthy = false;
      recordMonitorError('persistence', err, logger, { attempt });
      logger?.warn({ attempt, error: lastError }, 'Supabase persistence attempt failed');
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 500 * (2 ** attempt)));
    }
  }
  logger?.error({ error: safeError(error) }, 'Supabase persistence failed after retries');
  return false;
}

async function flushPending(logger) {
  if (!pendingSnapshot) return remoteHealthy;
  const snapshot = pendingSnapshot;
  pendingSnapshot = null;
  const waiters = saveWaiters;
  saveWaiters = [];

  const localOk = localSave(snapshot, logger);
  let remoteOk = false;
  if (supabaseConfig() && stateReady) {
    remoteSaveQueue = remoteSaveQueue
      .catch(() => false)
      .then(() => saveRemoteWithRetry(snapshot, logger));
    remoteOk = await remoteSaveQueue;
  } else if (!supabaseConfig()) {
    remoteOk = localOk;
  } else {
    lastError ||= 'Supabase is not ready; remote write was withheld to protect existing cloud data';
  }

  for (const resolve of waiters) resolve(Boolean(localOk && remoteOk));
  if (pendingSnapshot && !saveTimer) {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void flushPending(logger);
    }, 300);
    saveTimer.unref?.();
  }
  return Boolean(localOk && remoteOk);
}

export async function loadBotState(logger) {
  const config = supabaseConfig();
  if (config) {
    try {
      const remote = await remoteLoad(logger);
      const local = localLoad(logger);
      const remoteTime = Date.parse(remote?.savedAt || '');
      const localTime = Date.parse(local?.savedAt || '');
      const recovered = Number.isFinite(localTime) && (!Number.isFinite(remoteTime) || localTime > remoteTime);
      if (recovered) logger?.warn({ localSavedAt: local.savedAt, remoteSavedAt: remote?.savedAt || null }, 'Recovered a newer local backup; it will be synchronized to Supabase during initialization');
      remoteHealthy = true;
      stateReady = true;
      lastLoadAt = new Date().toISOString();
      lastError = null;
      const selected = recovered ? local : (remote || {});
      // Migrate the legacy JSON snapshot into the dedicated durable table, then load
      // the table as the authoritative observed-member index.
      await remoteUpsertSeenMembers(selected.seenGroupMembers || [], logger);
      selected.seenGroupMembers = await remoteLoadSeenMembers(logger);
      return selected;
    } catch (error) {
      remoteHealthy = false;
      stateReady = false;
      lastError = safeError(error);
      recordMonitorError('persistence', error, logger);
      logger?.error({ error: lastError }, 'Supabase is configured but unavailable; refusing to start with stale local state');
      throw error;
    }
  }

  const local = localLoad(logger);
  stateReady = true;
  remoteHealthy = false;
  logger?.warn('Supabase is not configured; bot state is local-only and may not survive redeployment');
  return local;
}

export function saveBotState(state, logger) {
  const now = Date.now();
  const recentGroupMessages = [...(state.groupRecentMessages || new Map()).entries()]
    .map(([groupId, messages]) => [groupId, (messages || []).filter(item => now - Number(item.at || 0) <= 5 * 60 * 1000).slice(-6)])
    .filter(([, messages]) => messages.length);
  const recentConversationActivity = [...(state.lastConversationActivity || new Map()).entries()]
    .filter(([, at]) => now - Number(at || 0) <= 3 * 60 * 1000);

  const snapshot = {
    version: 2,
    savedAt: new Date().toISOString(),
    conversations: [...state.conversations.entries()],
    groupRecentMessages: recentGroupMessages,
    lastConversationActivity: recentConversationActivity,
    seenGroupMembers: [...state.seenGroupMembers.entries()].map(([groupId, members]) => [groupId, [...members.entries()]]),
    groupScores: [...state.groupScores.entries()],
    rpgPlayers: [...(state.rpgPlayers || new Map()).entries()],
    dailyCheckins: [...state.dailyCheckins.entries()],
    groupModerationSettings: [...state.groupModerationSettings.entries()],
    groupSilenceUntil: [...(state.groupSilenceUntil || new Map()).entries()],
    userMemories: [...state.userMemories.entries()],
    memorySettings: [...(state.memorySettings || new Map()).entries()],
    personalityProfiles: [...(state.personalityProfiles || new Map()).entries()],
    holidayGreetingsSent: [...state.holidayGreetingsSent.entries()],
    userNicknames: [...(state.userNicknames || new Map()).entries()],
    groupRules: [...(state.groupRules || new Map()).entries()],
    groupActivityStats: [...(state.groupActivityStats || new Map()).entries()]
  };

  pendingSnapshot = snapshot;
  if (!supabaseConfig()) {
    const ok = localSave(snapshot, logger);
    pendingSnapshot = null;
    return Promise.resolve(ok);
  }
  if (!stateReady) {
    lastError ||= 'Supabase state is not ready; remote write was withheld';
    return Promise.resolve(false);
  }

  return new Promise(resolve => {
    saveWaiters.push(resolve);
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void flushPending(logger);
    }, 800);
    saveTimer.unref?.();
  });
}

export async function flushBotState(logger) {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (pendingSnapshot) return flushPending(logger);
  await remoteSaveQueue;
  return !supabaseConfig() || remoteHealthy;
}

export function getPersistenceStatus() {
  const configured = Boolean(supabaseConfig());
  return {
    configured,
    mode: configured ? 'supabase' : 'local-only',
    ready: stateReady && (!configured || remoteHealthy),
    durable: configured && remoteHealthy,
    pending: Boolean(pendingSnapshot || saveTimer),
    lastLoadAt,
    lastSaveAt,
    lastLocalSaveAt,
    lastError
  };
}
