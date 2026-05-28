'use strict';

const { WebhookClient } = require('discord.js');
const rcon = require('../core/rconClient');
const { sanitizeForRcon, sanitizeForDiscord } = require('../utils/sanitize');
const linkManager = require('./LinkManager');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

let webhookClient = null;

function getWebhook() {
  if (!webhookClient && config.discord.minecraftChatWebhookUrl) {
    webhookClient = new WebhookClient({ url: config.discord.minecraftChatWebhookUrl });
  }
  return webhookClient;
}

class ChatBridge {
  // Minecraft → Discord: called from API event handler
  async minecraftToDiscord(mcUuid, username, message) {
    if (!config.features.chatBridge) return;

    const hook = getWebhook();
    if (!hook) {
      logger.warn('ChatBridge: webhook not configured');
      return;
    }

    const safeMsg = sanitizeForDiscord(message);
    if (!safeMsg) return;

    // Avatar URL using Crafatar (Minecraft skin service)
    const avatarUrl = `https://crafatar.com/avatars/${mcUuid}?overlay`;

    // Show linked Discord username if available
    const link = linkManager.getLinkByUuid(mcUuid);
    const displayName = link ? `${username} (Discord連携済)` : username;

    await hook.send({
      content: safeMsg,
      username: displayName,
      avatarURL: avatarUrl,
      allowedMentions: { parse: [] },
    });
  }

  // Discord → Minecraft: called from message handler
  async discordToMinecraft(discordUsername, message) {
    if (!config.features.chatBridge) return;

    const safeMsg = sanitizeForRcon(message);
    if (!safeMsg) return;

    await rcon.send(`say [Discord] ${discordUsername}: ${safeMsg}`);
  }
}

module.exports = new ChatBridge();
