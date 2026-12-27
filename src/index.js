import 'dotenv/config';
import express from 'express';
import pino from 'pino';
import { QQBot } from '@tencent-connect/qqbot-nodejs';
import { createBot } from './bot.js';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const app = express();
app.get('/health', (_req, res) => res.json({
  ok: true,
  service: 'qq-group-ai-bot',
  platform: 'QQ Open Platform',
  time: new Date().toISOString()
}));

const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '0.0.0.0', () => logger.info({ port }, 'Health server listening'));

const appId = process.env.QQ_APP_ID;
const appSecret = process.env.QQ_APP_SECRET;
if (!appId || !appSecret) {
  logger.error('Missing QQ_APP_ID or QQ_APP_SECRET. Add both in the deployment environment.');
  process.exit(1);
}

const client = new QQBot({
  appId,
  appSecret,
  logger: console,
  // SDK defaults to the platform full intent set. The platform still controls
  // which message events this bot is approved to receive.
});

const bot = createBot({ client, logger });
let holidayTimer;
client.on('ready', () => {
  logger.info('Connected to QQ Open Platform Gateway');
  void bot.sendScheduledHolidayGreetings();
  if (!holidayTimer) {
    holidayTimer = setInterval(() => {
      void bot.sendScheduledHolidayGreetings().catch(err => logger.error({ err }, 'Holiday greeting scheduler failed'));
    }, 60_000);
  }
});
client.on('resumed', () => logger.info('QQ Gateway session resumed'));
client.on('disconnected', info => logger.warn({ info }, 'QQ Gateway disconnected'));
client.on('error', err => logger.error({ err }, 'QQ Gateway recoverable error'));
client.on('message', async (ctx, message) => {
  try {
    await bot.handleMessage(message);
  } catch (err) {
    logger.error({ err }, 'Message handler failed');
  }
});

const abort = new AbortController();
const shutdown = signal => {
  logger.info({ signal }, 'Shutting down');
  abort.abort();
  if (holidayTimer) clearInterval(holidayTimer);
  server.close();
};
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

try {
  await client.start(abort.signal);
} catch (err) {
  logger.fatal({ err }, 'QQ bot failed to start');
  process.exitCode = 1;
} finally {
  server.close();
}
