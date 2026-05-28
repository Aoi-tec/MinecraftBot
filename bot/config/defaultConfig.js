'use strict';

module.exports = {
  api: {
    host: process.env.API_HOST || '127.0.0.1',
    port: parseInt(process.env.API_PORT || '3000', 10),
  },
  discord: {
    token: process.env.DISCORD_TOKEN,
    guildId: process.env.GUILD_ID,
    pollChannelId: process.env.POLL_CHANNEL_ID,
    chatChannelId: process.env.CHAT_CHANNEL_ID,
    statusChannelId: process.env.STATUS_CHANNEL_ID,
    targetRoleId: process.env.TARGET_ROLE_ID,
    adminRoleId: process.env.ADMIN_ROLE_ID,
    minecraftChatWebhookUrl: process.env.MINECRAFT_CHAT_WEBHOOK_URL,
  },
  rcon: {
    host: process.env.RCON_HOST || '127.0.0.1',
    port: parseInt(process.env.RCON_PORT || '25575', 10),
    password: process.env.RCON_PASSWORD,
  },
  minecraft: {
    serverId: process.env.MC_SERVER_ID || 'main',
    host: process.env.MC_HOST || '127.0.0.1',
    port: parseInt(process.env.MC_PORT || '25565', 10),
    serviceName: process.env.MC_SERVICE_NAME || 'minecraft-server',
    serverDir: process.env.MC_SERVER_DIR || '/home/minecraft/minecraft-server',
  },
  bot: {
    uptimeLimitHours: parseFloat(process.env.UPTIME_LIMIT_HOURS || '4'),
    dateVoteThreshold: parseFloat(process.env.DATE_VOTE_THRESHOLD || '0.8'),
    nodeEnv: process.env.NODE_ENV || 'development',
  },
  bridgeSharedSecret: process.env.BRIDGE_SHARED_SECRET,
  features: {
    poll: process.env.FEATURE_POLL !== 'false',
    chatBridge: process.env.FEATURE_CHAT_BRIDGE !== 'false',
    accountLink: process.env.FEATURE_ACCOUNT_LINK !== 'false',
    metrics: process.env.FEATURE_METRICS !== 'false',
    autoStart: process.env.FEATURE_AUTO_START !== 'false',
    autoStop: process.env.FEATURE_AUTO_STOP !== 'false',
    statusDashboard: process.env.FEATURE_STATUS_DASHBOARD !== 'false',
  },
};
