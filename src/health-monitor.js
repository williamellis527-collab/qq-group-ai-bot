import { posthog } from './posthog.js';

const metrics = {
  startedAt: Date.now(),
  gatewayConnected: false,
  gatewayLastEventAt: null,
  gatewayConnectedAt: null,
  messagesReceived: 0,
  repliesSent: 0,
  aiRequests: 0,
  aiSuccesses: 0,
  aiFailures: 0,
  commandFailures: 0,
  handlerFailures: 0,
  persistenceFailures: 0,
  lastErrorAt: null,
  lastErrorCategory: null,
  lastErrorMessage: null
};

const persistedErrorCooldowns = new Map();

function safeMessage(error) {
  return String(error?.message || error || 'Unknown error')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(api[_-]?key|secret|token)(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[REDACTED]')
    .slice(0, 240);
}

// Keeps the stack frames but swaps the raw message for the redacted one.
function redactedError(error, message) {
  const redacted = new Error(message);
  redacted.name = error?.name || 'Error';
  const frames = String(error?.stack || '').split('\n').filter(line => /^\s+at /.test(line));
  redacted.stack = [`${redacted.name}: ${message}`, ...frames].join('\n');
  return redacted;
}

function persistErrorEvent(category, message) {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  const signature = category + ':' + message;
  const now = Date.now();
  if (now - (persistedErrorCooldowns.get(signature) || 0) < 60_000) return;
  persistedErrorCooldowns.set(signature, now);
  while (persistedErrorCooldowns.size > 100) persistedErrorCooldowns.delete(persistedErrorCooldowns.keys().next().value);

  void fetch(url + '/rest/v1/interaction_logs', {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({
      platform: 'qq',
      event_type: 'system_error',
      trigger_keyword: String(category).slice(0, 80),
      metadata: { category, message, recordedAt: new Date(now).toISOString() }
    }),
    signal: AbortSignal.timeout(5000)
  }).catch(() => {
    // Railway logs remain the fallback if the database itself is unavailable.
  });
}

export function incrementMetric(name, amount = 1) {
  if (Object.hasOwn(metrics, name) && typeof metrics[name] === 'number') {
    metrics[name] += amount;
  }
}

export function setGatewayStatus(connected) {
  metrics.gatewayConnected = Boolean(connected);
  metrics.gatewayLastEventAt = new Date().toISOString();
  if (connected) metrics.gatewayConnectedAt = metrics.gatewayLastEventAt;
}

export function recordMonitorError(category, error, logger, context = {}) {
  if (category === 'ai') metrics.aiFailures += 1;
  else if (category === 'command') metrics.commandFailures += 1;
  else if (category === 'handler') metrics.handlerFailures += 1;
  else if (category === 'persistence') metrics.persistenceFailures += 1;
  const message = safeMessage(error);
  metrics.lastErrorAt = new Date().toISOString();
  metrics.lastErrorCategory = category;
  metrics.lastErrorMessage = message;
  logger?.error({ category, error: message, ...context }, 'Bot operation failed');
  persistErrorEvent(category, message);
  posthog?.captureException(redactedError(error, message), { properties: { category } });
}

export function getMonitorSnapshot(persistence = null) {
  const uptimeSeconds = Math.floor((Date.now() - metrics.startedAt) / 1000);
  return {
    uptimeSeconds,
    gateway: {
      connected: metrics.gatewayConnected,
      lastEventAt: metrics.gatewayLastEventAt,
      connectedAt: metrics.gatewayConnectedAt
    },
    activity: {
      messagesReceived: metrics.messagesReceived,
      repliesSent: metrics.repliesSent
    },
    ai: {
      requests: metrics.aiRequests,
      successes: metrics.aiSuccesses,
      failures: metrics.aiFailures
    },
    errors: {
      commandFailures: metrics.commandFailures,
      handlerFailures: metrics.handlerFailures,
      persistenceFailures: metrics.persistenceFailures,
      lastErrorAt: metrics.lastErrorAt,
      lastErrorCategory: metrics.lastErrorCategory,
      lastErrorMessage: metrics.lastErrorMessage
    },
    persistence
  };
}
