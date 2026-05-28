'use strict';

const { Rcon } = require('rcon-client');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

let rcon = null;
let connecting = false;

async function connect() {
  if (connecting) return;
  connecting = true;
  try {
    rcon = new Rcon({
      host: config.rcon.host,
      port: config.rcon.port,
      password: config.rcon.password,
      timeout: 5000,
    });
    rcon.on('error', (err) => {
      logger.warn('RCON error:', err.message);
      rcon = null;
    });
    rcon.on('end', () => {
      logger.warn('RCON connection closed');
      rcon = null;
    });
    await rcon.connect();
    logger.info('RCON connected');
  } catch (err) {
    logger.warn('RCON connect failed:', err.message);
    rcon = null;
  } finally {
    connecting = false;
  }
}

async function send(command) {
  if (!rcon) {
    await connect();
  }
  if (!rcon) {
    throw new Error('RCON not connected');
  }
  try {
    const result = await rcon.send(command);
    return result;
  } catch (err) {
    logger.warn('RCON send failed:', err.message);
    rcon = null;
    throw err;
  }
}

async function disconnect() {
  if (rcon) {
    await rcon.end();
    rcon = null;
  }
}

function isConnected() {
  return rcon !== null;
}

module.exports = { connect, send, disconnect, isConnected };
