'use strict';

const cron = require('node-cron');
const logger = require('../utils/logger');

const jobs = [];

// Register a cron job
// expression: cron expression e.g. '* * * * *'
function register(name, expression, fn) {
  const job = cron.schedule(expression, async () => {
    try {
      await fn();
    } catch (err) {
      logger.error(`Scheduler job [${name}] error:`, err);
    }
  });
  jobs.push({ name, job });
  logger.info(`Scheduler registered: [${name}] ${expression}`);
}

function stopAll() {
  for (const { name, job } of jobs) {
    job.stop();
    logger.info(`Scheduler stopped: [${name}]`);
  }
}

module.exports = { register, stopAll };
