'use strict';

require('dotenv').config();

const { createClient, getClient, login } = require('./core/discordClient');
const { startApiServer, stopApiServer } = require('./core/apiServer');
const scheduler = require('./core/scheduler');
const { getDb } = require('./db/database');
const { handleInteraction } = require('./handlers/interactionHandler');
const { handleMessage } = require('./handlers/messageHandler');
const apiEventHandler = require('./handlers/apiEventHandler');
const serverManager = require('./modules/ServerManager');
const pollManager = require('./modules/PollManager');
const dashboardManager = require('./modules/DashboardManager');
const metricsCollector = require('./modules/MetricsCollector');
const config = require('./config/defaultConfig');
const logger = require('./utils/logger');

async function main() {
  // Validate critical config
  if (!config.bridgeSharedSecret || config.bridgeSharedSecret.length < 64) {
    logger.error('BRIDGE_SHARED_SECRET must be at least 64 hex chars (256bit). Generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
    process.exit(1);
  }

  // Initialize DB
  getDb();

  // Initialize server state record if missing
  const state = serverManager.getState();
  if (!state) {
    serverManager._updateState('stopped');
  }

  // Create Discord client
  const client = createClient();

  // Wire up event handlers
  client.on('interactionCreate', handleInteraction);
  client.on('messageCreate', handleMessage);

  client.once('ready', async () => {
    logger.info('Bot ready, initializing modules...');

    // Initialize dashboard
    await dashboardManager.initialize();

    // Set up metrics alerts
    metricsCollector.onAlert(async (alert) => {
      await dashboardManager.sendAlert(alert.type, alert.value);
    });

    // Register scheduler jobs
    registerSchedulerJobs();

    logger.info('All modules initialized');
  });

  // Start API server
  startApiServer(apiEventHandler);

  // Login to Discord
  await login();
}

function registerSchedulerJobs() {
  // Every minute: check expired polls and scheduled server actions
  scheduler.register('poll-tick', '* * * * *', async () => {
    if (!config.features.poll) return;
    await pollTick();
  });

  // Every 30 seconds: sync server status and update dashboard
  scheduler.register('status-sync', '*/1 * * * *', async () => {
    await serverManager.syncStatus();
    if (config.features.statusDashboard) {
      await dashboardManager.update();
    }
  });

  // Every day at 00:00: create weekly poll (Monday)
  scheduler.register('weekly-poll', '0 0 * * 1', async () => {
    if (!config.features.poll) return;
    await createWeeklyPoll();
  });
}

async function pollTick() {
  const poll = pollManager.getActivePoll();
  if (!poll) return;

  const now = new Date();

  // Date deadline passed and still open → close date voting
  if (poll.status === 'open' && poll.date_deadline && new Date(poll.date_deadline) < now) {
    logger.info('Closing date voting for poll', poll.poll_id);
    const result = await pollManager.closeDateVoting(poll);
    if (!result.decided) {
      // Notify no session this week
      await notifyNoPoll();
    }
  }

  // Time deadline passed and date decided → close time voting
  if (poll.status === 'date_decided' && poll.time_deadline && new Date(poll.time_deadline) < now) {
    logger.info('Closing time voting for poll', poll.poll_id);
    const result = await pollManager.closeTimeVoting(poll);
    if (config.features.autoStart) {
      const stopAt = new Date(result.scheduledAt.getTime() + config.bot.uptimeLimitHours * 3_600_000);
      serverManager.setScheduledStart(result.scheduledAt.toISOString(), stopAt.toISOString());
      await dashboardManager.update();
    }
  }

  // Scheduled start time reached
  if (poll.status === 'scheduled') {
    const state = serverManager.getState();
    if (state?.scheduled_start && new Date(state.scheduled_start) <= now) {
      if (config.features.autoStart && state.status === 'stopped') {
        logger.info('Auto-starting Minecraft server (scheduled)');
        pollManager.markRunning(poll.poll_id);
        await serverManager.start();
        await dashboardManager.update();
      }
    }
  }

  // Auto-stop check
  if (config.features.autoStop) {
    const state = serverManager.getState();
    if (state?.status === 'running' && state.stop_at && new Date(state.stop_at) <= now) {
      logger.info('Auto-stopping Minecraft server (uptime limit reached)');
      await serverManager.stop();
      if (poll.status === 'running') {
        pollManager.markFinished(poll.poll_id);
      }
      await dashboardManager.update();
      // Trigger next week's poll
      if (config.features.poll) {
        await createWeeklyPoll();
      }
    }
  }
}

async function createWeeklyPoll() {
  const client = getClient();
  if (!client || !config.discord.pollChannelId) return;
  try {
    const channel = await client.channels.fetch(config.discord.pollChannelId);
    await pollManager.createWeeklyPoll(channel);
  } catch (err) {
    logger.error('Failed to create weekly poll:', err);
  }
}

async function notifyNoPoll() {
  const client = getClient();
  if (!client || !config.discord.pollChannelId) return;
  try {
    const channel = await client.channels.fetch(config.discord.pollChannelId);
    await channel.send('📭 今週の開催条件（80%以上の参加同意）を満たしませんでした。来週また投票します。');
  } catch (err) {
    logger.error('Failed to send no-poll notification:', err);
  }
}

// Graceful shutdown
async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down...`);
  scheduler.stopAll();
  await stopApiServer();
  const client = getClient();
  if (client) client.destroy();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => {
  logger.error('Unhandled rejection:', err);
});

main().catch((err) => {
  logger.error('Fatal startup error:', err);
  process.exit(1);
});
