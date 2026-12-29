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
  lastErrorAt: null,
  lastErrorCategory: null,
  lastErrorMessage: null
};

function safeMessage(error) {
  return String(error?.message || error || 'Unknown error')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(api[_-]?key|secret|token)(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[REDACTED]')
    .slice(0, 240);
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
  metrics.lastErrorAt = new Date().toISOString();
  metrics.lastErrorCategory = category;
  metrics.lastErrorMessage = safeMessage(error);
  logger?.error({ category, error: metrics.lastErrorMessage, ...context }, 'Bot operation failed');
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
      lastErrorAt: metrics.lastErrorAt,
      lastErrorCategory: metrics.lastErrorCategory,
      lastErrorMessage: metrics.lastErrorMessage
    },
    persistence
  };
}
