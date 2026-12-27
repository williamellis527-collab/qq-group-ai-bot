import 'dotenv/config';
import express from 'express';
import { WebSocketServer } from 'ws';
import pino from 'pino';
import { createBot } from './bot.js';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const app = express();
app.get('/health', (_req, res) => res.json({ ok: true, service: 'qq-group-ai-bot', time: new Date().toISOString() }));

const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '0.0.0.0', () => logger.info({ port }, 'Health server listening'));
const wss = new WebSocketServer({ noServer: true });
const bot = createBot({ logger });

server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/onebot/v11/ws') return socket.destroy();
  const expected = process.env.ONEBOT_ACCESS_TOKEN;
  if (expected && req.headers.authorization !== `Bearer ${expected}`) return socket.destroy();
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});

wss.on('connection', ws => {
  logger.info('OneBot adapter connected');
  ws.on('message', async raw => {
    try {
      const event = JSON.parse(raw.toString());
      const response = await bot.handleEvent(event);
      if (response) ws.send(JSON.stringify(response));
    } catch (error) {
      logger.error({ err: error }, 'Failed to process OneBot event');
    }
  });
  ws.on('close', () => logger.warn('OneBot adapter disconnected'));
});

process.on('SIGTERM', () => { logger.info('Shutting down'); wss.close(); server.close(); });
process.on('SIGINT', () => { wss.close(); server.close(); });
