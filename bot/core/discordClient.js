'use strict';

const { Client, GatewayIntentBits, Partials } = require('discord.js');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

let client;

function createClient() {
  client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
    ],
    partials: [Partials.Message, Partials.Channel],
  });

  client.once('ready', () => {
    logger.info(`Discord Bot ready: ${client.user.tag}`);
  });

  return client;
}

function getClient() {
  return client;
}

async function login() {
  if (!config.discord.token) {
    throw new Error('DISCORD_TOKEN is not set');
  }
  await client.login(config.discord.token);
}

async function getGuild() {
  return client.guilds.fetch(config.discord.guildId);
}

async function getTargetRoleMembers() {
  const guild = await getGuild();
  await guild.members.fetch();
  const role = guild.roles.cache.get(config.discord.targetRoleId);
  if (!role) return [];
  return [...role.members.values()];
}

module.exports = { createClient, getClient, login, getGuild, getTargetRoleMembers };
