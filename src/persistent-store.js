import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function resolveDataDirectory() {
  if (process.env.BOT_DATA_DIR) return path.resolve(process.env.BOT_DATA_DIR);
  if (process.env.RAILWAY_ENVIRONMENT) return '/data';
  return path.resolve(process.cwd(), 'data');
}

const dataDirectory = resolveDataDirectory();
const dataFile = path.join(dataDirectory, 'bot-memory.json');

export function loadBotState(logger) {
  try {
    mkdirSync(dataDirectory, { recursive: true });
    if (!existsSync(dataFile)) return {};
    const parsed = JSON.parse(readFileSync(dataFile, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    logger?.warn({ err: error, dataDirectory }, 'Could not load persistent bot memory; starting with empty state');
    return {};
  }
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
    holidayGreetingsSent: [...state.holidayGreetingsSent.entries()]
  };
  const tempFile = `${dataFile}.${process.pid}.tmp`;
  try {
    mkdirSync(dataDirectory, { recursive: true });
    writeFileSync(tempFile, JSON.stringify(snapshot), 'utf8');
    renameSync(tempFile, dataFile);
    return true;
  } catch (error) {
    logger?.error({ err: error, dataDirectory }, 'Could not save persistent bot memory');
    return false;
  }
}
