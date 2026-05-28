'use strict';

const { getClient } = require('../core/discordClient');
const serverManager = require('./ServerManager');
const metricsCollector = require('./MetricsCollector');
const { buildServerStatusEmbed, buildServerControlButtons } = require('../utils/embedBuilders');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

let dashboardMessageId = null;

class DashboardManager {
  async initialize() {
    if (!config.features.statusDashboard) return;
    if (!config.discord.statusChannelId) return;

    const channel = await this._getStatusChannel();
    if (!channel) return;

    // Try to find existing dashboard message or create one
    const messages = await channel.messages.fetch({ limit: 10 });
    const existing = messages.find((m) => m.author.id === getClient().user.id && m.embeds.length > 0);

    if (existing) {
      dashboardMessageId = existing.id;
      logger.info('Dashboard: using existing message', dashboardMessageId);
    } else {
      await this.postDashboard(channel);
    }
  }

  async postDashboard(channel) {
    const state = serverManager.getState();
    const metrics = metricsCollector.get();
    const embed = buildServerStatusEmbed(state, metrics);
    const rows = buildServerControlButtons(false, state?.status);

    const msg = await channel.send({ embeds: [embed], components: rows });
    dashboardMessageId = msg.id;
    logger.info('Dashboard: posted message', dashboardMessageId);
    return msg;
  }

  async update() {
    if (!config.features.statusDashboard) return;
    if (!dashboardMessageId) return;

    const channel = await this._getStatusChannel();
    if (!channel) return;

    try {
      const msg = await channel.messages.fetch(dashboardMessageId);
      const state = serverManager.getState();
      const metrics = metricsCollector.get();
      const embed = buildServerStatusEmbed(state, metrics);
      const rows = buildServerControlButtons(false, state?.status);
      await msg.edit({ embeds: [embed], components: rows });
    } catch (err) {
      logger.warn('Dashboard update failed:', err.message);
      dashboardMessageId = null;
    }
  }

  async sendAlert(type, value) {
    const channel = await this._getStatusChannel();
    if (!channel) return;

    const messages = {
      tps: `⚠️ TPS低下警告: ${value.toFixed(1)} TPS (閾値: 15)`,
      mspt: `⚠️ MSPT高負荷警告: ${value.toFixed(2)} ms/tick (閾値: 50ms)`,
    };
    const msg = messages[type] || `⚠️ アラート: ${type} = ${value}`;
    await channel.send({ content: msg });
  }

  async _getStatusChannel() {
    const client = getClient();
    if (!client || !config.discord.statusChannelId) return null;
    try {
      return await client.channels.fetch(config.discord.statusChannelId);
    } catch {
      return null;
    }
  }
}

module.exports = new DashboardManager();
