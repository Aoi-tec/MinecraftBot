'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

let app;
let server;

function createApiServer(apiEventHandler) {
  app = express();
  app.use(express.json({ limit: '64kb' }));

  // Rate limiter for bridge events: per IP, 60 req/min
  const bridgeLimiter = rateLimit({
    windowMs: 60_000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.headers['x-server-id'] || req.ip,
  });

  app.use('/api/minecraft/events', bridgeLimiter);

  // Mount event routes
  app.post('/api/minecraft/events/chat', apiEventHandler.handleChat);
  app.post('/api/minecraft/events/join', apiEventHandler.handleJoin);
  app.post('/api/minecraft/events/leave', apiEventHandler.handleLeave);
  app.post('/api/minecraft/events/link', apiEventHandler.handleLink);
  app.post('/api/minecraft/events/metrics', apiEventHandler.handleMetrics);

  app.get('/health', (_req, res) => res.json({ ok: true }));

  return app;
}

function startApiServer(apiEventHandler) {
  createApiServer(apiEventHandler);
  const host = config.api.host;
  const port = config.api.port;
  server = app.listen(port, host, () => {
    logger.info(`API server listening on ${host}:${port}`);
  });
  return server;
}

function stopApiServer() {
  return new Promise((resolve) => {
    if (server) {
      server.close(() => {
        logger.info('API server stopped');
        resolve();
      });
    } else {
      resolve();
    }
  });
}

module.exports = { startApiServer, stopApiServer };
