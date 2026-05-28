'use strict';

const logger = require('../utils/logger');

// In-memory only — no DB writes
const TPS_ALERT_THRESHOLD = 15.0;
const MSPT_ALERT_THRESHOLD = 50.0;

class MetricsCollector {
  constructor() {
    this.latest = null;
    this.alertCallback = null;
  }

  onAlert(fn) {
    this.alertCallback = fn;
  }

  update(data) {
    const prev = this.latest;
    this.latest = {
      tps: data.tps,
      mspt: data.mspt,
      players: data.players,
      timestamp: data.timestamp || new Date().toISOString(),
    };

    this._checkAlerts(prev);
  }

  _checkAlerts(prev) {
    if (!this.alertCallback) return;
    const { tps, mspt } = this.latest;

    if (tps != null && tps < TPS_ALERT_THRESHOLD) {
      const wasOk = !prev || prev.tps == null || prev.tps >= TPS_ALERT_THRESHOLD;
      if (wasOk) {
        logger.warn(`TPS alert: ${tps}`);
        this.alertCallback({ type: 'tps', value: tps });
      }
    }
    if (mspt != null && mspt > MSPT_ALERT_THRESHOLD) {
      const wasOk = !prev || prev.mspt == null || prev.mspt <= MSPT_ALERT_THRESHOLD;
      if (wasOk) {
        logger.warn(`MSPT alert: ${mspt}`);
        this.alertCallback({ type: 'mspt', value: mspt });
      }
    }
  }

  get() {
    return this.latest;
  }

  clear() {
    this.latest = null;
  }
}

module.exports = new MetricsCollector();
