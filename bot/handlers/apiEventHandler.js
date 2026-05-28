'use strict';

const { verifyBridgeRequest } = require('../utils/auth');
const chatBridge = require('../modules/ChatBridge');
const linkManager = require('../modules/LinkManager');
const metricsCollector = require('../modules/MetricsCollector');
const serverManager = require('../modules/ServerManager');
const dashboardManager = require('../modules/DashboardManager');
const { getClient } = require('../core/discordClient');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');
const rcon = require('../core/rconClient');

async function handleChat(req, res) {
  if (!verifyBridgeRequest(req, res)) return;

  if (!config.features.chatBridge) {
    return res.status(204).end();
  }

  const { uuid, username, message } = req.body;
  if (!uuid || !username || !message) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  res.status(204).end();

  try {
    await chatBridge.minecraftToDiscord(uuid, username, message);
  } catch (err) {
    logger.error('handleChat error:', err);
  }
}

async function handleJoin(req, res) {
  if (!verifyBridgeRequest(req, res)) return;

  const { uuid, username } = req.body;
  if (!uuid || !username) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  res.status(204).end();

  try {
    // Update username if linked
    if (config.features.accountLink) {
      linkManager.updateUsername(uuid, username);
    }

    // Update server state
    serverManager._updateState('running', { last_seen_at: new Date().toISOString() });

    // Notify Discord
    const channel = await _getChatChannel();
    if (channel) {
      await channel.send({ content: `✅ **${username}** がMinecraftに参加しました` });
    }

    await dashboardManager.update();
  } catch (err) {
    logger.error('handleJoin error:', err);
  }
}

async function handleLeave(req, res) {
  if (!verifyBridgeRequest(req, res)) return;

  const { uuid, username } = req.body;
  if (!uuid || !username) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  res.status(204).end();

  try {
    const channel = await _getChatChannel();
    if (channel) {
      await channel.send({ content: `🚪 **${username}** がMinecraftから退出しました` });
    }
    await dashboardManager.update();
  } catch (err) {
    logger.error('handleLeave error:', err);
  }
}

async function handleLink(req, res) {
  if (!verifyBridgeRequest(req, res)) return;

  if (!config.features.accountLink) {
    return res.status(204).end();
  }

  const { uuid, username, code } = req.body;
  if (!uuid || !username || !code) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  const result = linkManager.verifyAndLink(uuid, username, code);

  if (!result.success) {
    linkManager.incrementFail(code);
    // Notify Minecraft of failure via RCON
    try {
      const reasons = {
        invalid_code: 'コードが無効です',
        expired: 'コードの有効期限が切れています',
        max_fails_exceeded: 'コードが無効化されました（失敗回数超過）',
        uuid_already_linked: 'このMinecraftアカウントは別のDiscordアカウントと連携済みです',
        discord_already_linked: 'このDiscordアカウントは別のMinecraftアカウントと連携済みです',
      };
      const msg = reasons[result.reason] || '連携に失敗しました';
      await rcon.send(`tell ${username} §c[Bot] 連携失敗: ${msg}`);
    } catch (_) {}
    return res.status(200).json({ success: false, reason: result.reason });
  }

  // Success: notify Minecraft and Discord
  try {
    await rcon.send(`tell ${username} §a[Bot] Discordアカウントとの連携が完了しました！`);
  } catch (_) {}

  try {
    const client = getClient();
    const guild = await client.guilds.fetch(config.discord.guildId);
    const member = await guild.members.fetch(result.discordId);
    await member.send({
      content: `✅ Minecraftアカウント **${username}** との連携が完了しました！`,
    });
  } catch (_) {}

  res.status(200).json({ success: true });
}

async function handleMetrics(req, res) {
  if (!verifyBridgeRequest(req, res)) return;

  if (!config.features.metrics) {
    return res.status(204).end();
  }

  const { tps, mspt, players, timestamp } = req.body;
  res.status(204).end();

  try {
    metricsCollector.update({ tps, mspt, players, timestamp });
    await dashboardManager.update();
  } catch (err) {
    logger.error('handleMetrics error:', err);
  }
}

async function _getChatChannel() {
  const client = getClient();
  if (!client || !config.discord.chatChannelId) return null;
  try {
    return await client.channels.fetch(config.discord.chatChannelId);
  } catch {
    return null;
  }
}

module.exports = { handleChat, handleJoin, handleLeave, handleLink, handleMetrics };
