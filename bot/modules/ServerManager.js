'use strict';

const { exec } = require('child_process');
const { promisify } = require('util');
const { status: mcStatus } = require('minecraft-server-util');
const rcon = require('../core/rconClient');
const { getDb, now } = require('../db/database');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

const execAsync = promisify(exec);
const STOP_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 2_000;

class ServerManager {
  async start() {
    logger.info('Starting Minecraft server via systemctl');
    this._updateState('starting');
    await execAsync(`sudo systemctl start ${config.minecraft.serviceName}`);
    // Wait for server to become reachable
    await this._waitForOnline(60_000);
    this._updateState('running', { started_at: now() });
    logger.info('Minecraft server started');
  }

  async stop() {
    logger.info('Stopping Minecraft server (graceful)');
    this._updateState('stopping');
    try {
      await rcon.send('say サーバーを停止します');
    } catch (_) {}

    try {
      await rcon.send('stop');
    } catch (_) {}

    const stopped = await this._waitForOffline(STOP_TIMEOUT_MS);
    if (!stopped) {
      logger.warn('Graceful stop timed out — forcing systemctl stop');
      await execAsync(`sudo systemctl stop ${config.minecraft.serviceName}`);
    }

    await rcon.disconnect();
    this._updateState('stopped', { started_at: null, stop_at: null });
    logger.info('Minecraft server stopped');
  }

  async restart() {
    await this.stop();
    await this.start();
  }

  async ping() {
    try {
      const result = await mcStatus(config.minecraft.host, config.minecraft.port, {
        timeout: 5000,
      });
      return { online: true, players: result.players.online };
    } catch (_) {
      return { online: false, players: 0 };
    }
  }

  async syncStatus() {
    const { online } = await this.ping();
    const state = this.getState();
    if (!online && state?.status === 'running') {
      this._updateState('stopped', { started_at: null });
    } else if (online && state?.status === 'stopped') {
      this._updateState('running');
    }
  }

  getState() {
    return getDb().prepare('SELECT * FROM server_state WHERE id = 1').get();
  }

  _updateState(status, extra = {}) {
    const db = getDb();
    const state = this.getState();
    if (state) {
      db.prepare(
        `UPDATE server_state SET
          status = ?, started_at = ?, scheduled_start = ?, stop_at = ?,
          last_seen_at = ?, updated_at = ?
         WHERE id = 1`
      ).run(
        status,
        extra.started_at ?? state.started_at,
        extra.scheduled_start ?? state.scheduled_start,
        extra.stop_at ?? state.stop_at,
        extra.last_seen_at ?? state.last_seen_at,
        now()
      );
    } else {
      db.prepare(
        `INSERT INTO server_state (id, server_id, status, scheduled_start, started_at, stop_at, last_seen_at, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        config.minecraft.serverId,
        status,
        extra.scheduled_start ?? null,
        extra.started_at ?? null,
        extra.stop_at ?? null,
        null,
        now()
      );
    }
  }

  setScheduledStart(isoTime, stopAt) {
    const db = getDb();
    db.prepare(
      'UPDATE server_state SET scheduled_start = ?, stop_at = ?, updated_at = ? WHERE id = 1'
    ).run(isoTime, stopAt, now());
  }

  async _waitForOnline(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const { online } = await this.ping();
      if (online) return true;
      await sleep(POLL_INTERVAL_MS);
    }
    return false;
  }

  async _waitForOffline(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const { online } = await this.ping();
      if (!online) return true;
      await sleep(POLL_INTERVAL_MS);
    }
    return false;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = new ServerManager();
