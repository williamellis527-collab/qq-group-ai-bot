import 'dotenv/config';
import express from 'express';
import pino from 'pino';
import { QQBot } from '@tencent-connect/qqbot-nodejs';
import { createBot } from './bot.js';
import { getPersistenceStatus } from './persistent-store.js';
import { getMonitorSnapshot, recordMonitorError, setGatewayStatus } from './health-monitor.js';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const app = express();
const port = Number(process.env.PORT || 3000);
const abort = new AbortController();

// The SDK throws without credentials, so only build the bot when both are set.
const hasCredentials = Boolean(process.env.QQ_APP_ID && process.env.QQ_APP_SECRET);
const client = hasCredentials
  ? new QQBot({
    appId: process.env.QQ_APP_ID,
    appSecret: process.env.QQ_APP_SECRET,
    logger: console
  })
  : null;
const bot = client && createBot({ client, logger });

function publicHealthSnapshot() {
  const persistence = getPersistenceStatus();
  const status = getMonitorSnapshot(persistence);
  return {
    service: 'qq-group-ai-bot',
    platform: 'QQ Open Platform',
    uptimeSeconds: status.uptimeSeconds,
    gatewayConnected: status.gateway.connected,
    persistence: {
      mode: persistence.mode,
      ready: persistence.ready,
      durable: persistence.durable,
      pending: persistence.pending,
      lastSaveAt: persistence.lastSaveAt,
      hasError: Boolean(persistence.lastError)
    },
    ai: status.ai,
    errors: {
      commandFailures: status.errors.commandFailures,
      handlerFailures: status.errors.handlerFailures,
      persistenceFailures: status.errors.persistenceFailures,
      lastErrorAt: status.errors.lastErrorAt,
      lastErrorCategory: status.errors.lastErrorCategory
    },
    time: new Date().toISOString()
  };
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, ...publicHealthSnapshot() });
});

app.get('/ready', (_req, res) => {
  const snapshot = publicHealthSnapshot();
  const ready = snapshot.gatewayConnected && snapshot.persistence.ready && snapshot.persistence.durable;
  res.status(ready ? 200 : 503).json({ ok: ready, ...snapshot });
});

const server = app.listen(port, '0.0.0.0', () => logger.info({ port }, 'Health server listening'));

if (!hasCredentials) {
  logger.fatal('Missing QQ_APP_ID or QQ_APP_SECRET. Add both in the deployment environment.');
  server.close();
  process.exitCode = 1;
} else {
  let holidayTimer;
  client.on('ready', () => {
    setGatewayStatus(true);
    logger.info('Connected to QQ Open Platform Gateway');
    void bot.sendScheduledHolidayGreetings().catch(err => recordMonitorError('scheduler', err, logger));
    if (!holidayTimer) {
      holidayTimer = setInterval(() => {
        void bot.sendScheduledHolidayGreetings().catch(err => recordMonitorError('scheduler', err, logger));
      }, 60_000);
    }
  });
  client.on('resumed', () => {
    setGatewayStatus(true);
    logger.info('QQ Gateway session resumed');
  });
  client.on('disconnected', info => {
    setGatewayStatus(false);
    logger.warn({ info }, 'QQ Gateway disconnected');
  });
  client.on('error', err => recordMonitorError('gateway', err, logger));
  client.on('message', async (_ctx, message) => {
    try {
      await bot.handleMessage(message);
    } catch (err) {
      recordMonitorError('handler', err, logger);
    }
  });

  let shuttingDown = false;
  const shutdown = async signal => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');
    abort.abort();
    if (holidayTimer) clearInterval(holidayTimer);
    try {
      await bot.flushPersistence();
    } catch (err) {
      recordMonitorError('persistence_shutdown', err, logger);
    }
    server.close();
  };
  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });

  try {
    const persistence = await bot.initialize();
    logger.info({
      mode: persistence.mode,
      durable: persistence.durable,
      lastLoadAt: persistence.lastLoadAt
    }, 'Bot state initialization complete');
    await client.start(abort.signal);
  } catch (err) {
    recordMonitorError('startup', err, logger);
    process.exitCode = 1;
  } finally {
    if (holidayTimer) clearInterval(holidayTimer);
    try {
      await bot.flushPersistence();
    } catch (err) {
      recordMonitorError('persistence_shutdown', err, logger);
    }
    server.close();
  }
}
