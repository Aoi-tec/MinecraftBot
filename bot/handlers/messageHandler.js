'use strict';

const chatBridge = require('../modules/ChatBridge');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

async function handleMessage(message) {
  // Ignore DMs
  if (!message.guild) return;

  // Only process messages in #minecraft-chat
  if (message.channelId !== config.discord.chatChannelId) return;

  // Echo loop prevention: ignore bot and webhook messages
  if (message.author.id === message.client.user.id) return;
  if (message.webhookId) return;
  if (message.author.bot) return;

  if (!config.features.chatBridge) return;

  const username = message.member?.displayName || message.author.username;

  try {
    await chatBridge.discordToMinecraft(username, message.content);
  } catch (err) {
    logger.error('messageHandler error:', err.message);
  }
}

module.exports = { handleMessage };
