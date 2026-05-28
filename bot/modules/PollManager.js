'use strict';

const crypto = require('crypto');
const { getDb, now } = require('../db/database');
const { getTargetRoleMembers } = require('../core/discordClient');
const { buildPollEmbed, buildPollDateButtons } = require('../utils/embedBuilders');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

const DAYS = ['fri', 'sat', 'sun'];
const HOURS = [19, 20, 21, 22];

// Map weekday offset (0=Mon) to date
function getWeekDates(baseDate) {
  const base = new Date(baseDate);
  const day = base.getDay(); // 0=Sun..6=Sat
  // Monday of this week
  const monday = new Date(base);
  monday.setDate(base.getDate() - ((day + 6) % 7));

  const fri = new Date(monday);
  fri.setDate(monday.getDate() + 4);
  const sat = new Date(monday);
  sat.setDate(monday.getDate() + 5);
  const sun = new Date(monday);
  sun.setDate(monday.getDate() + 6);

  return { fri, sat, sun };
}

class PollManager {
  // Create and post a new weekly poll
  async createWeeklyPoll(channel) {
    const db = getDb();
    const today = new Date();
    const pollId = crypto.randomUUID();
    const weekStart = today.toISOString().split('T')[0];

    // Date deadline: next Sunday 23:59 JST (stored as UTC)
    const { sun } = getWeekDates(today);
    sun.setHours(23, 59, 0, 0);
    const dateDeadline = sun.toISOString();

    const createdAt = now();

    db.prepare(
      `INSERT INTO weekly_polls (poll_id, week_start, status, date_deadline, created_at, updated_at)
       VALUES (?, ?, 'open', ?, ?, ?)`
    ).run(pollId, weekStart, dateDeadline, createdAt, createdAt);

    const row = db.prepare('SELECT * FROM weekly_polls WHERE poll_id = ?').get(pollId);
    const votes = [];
    const members = await getTargetRoleMembers();

    const embed = buildPollEmbed(row, votes, members.length);
    const rows = buildPollDateButtons(pollId, null);

    const msg = await channel.send({ embeds: [embed], components: rows });

    db.prepare('UPDATE weekly_polls SET date_msg_id = ?, updated_at = ? WHERE poll_id = ?').run(
      msg.id,
      now(),
      pollId
    );

    logger.info(`Weekly poll created: ${pollId}`);
    return row;
  }

  // Toggle a vote (button press)
  async toggleVote(pollId, discordId, field) {
    const db = getDb();
    const poll = db.prepare('SELECT * FROM weekly_polls WHERE poll_id = ?').get(pollId);
    if (!poll || poll.status !== 'open') return null;

    const existing = db
      .prepare('SELECT * FROM poll_votes WHERE weekly_poll_id = ? AND discord_id = ?')
      .get(poll.id, discordId);

    if (existing) {
      const newVal = existing[field] ? 0 : 1;
      db.prepare(`UPDATE poll_votes SET ${field} = ?, updated_at = ? WHERE id = ?`).run(
        newVal,
        now(),
        existing.id
      );
    } else {
      const cols = ['vote_fri', 'vote_sat', 'vote_sun', 'vote_19', 'vote_20', 'vote_21', 'vote_22'];
      const vals = cols.map((c) => (c === field ? 1 : 0));
      db.prepare(
        `INSERT INTO poll_votes (weekly_poll_id, discord_id, vote_fri, vote_sat, vote_sun, vote_19, vote_20, vote_21, vote_22, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(poll.id, discordId, ...vals, now());
    }

    return this.getVotes(poll.id);
  }

  getVotes(weeklyPollId) {
    return getDb()
      .prepare('SELECT * FROM poll_votes WHERE weekly_poll_id = ?')
      .all(weeklyPollId);
  }

  getActivePoll() {
    return getDb()
      .prepare(`SELECT * FROM weekly_polls WHERE status IN ('open', 'date_decided') ORDER BY id DESC LIMIT 1`)
      .get();
  }

  getUserVote(weeklyPollId, discordId) {
    return getDb()
      .prepare('SELECT * FROM poll_votes WHERE weekly_poll_id = ? AND discord_id = ?')
      .get(weeklyPollId, discordId);
  }

  // Close date voting and determine winner date
  async closeDateVoting(poll) {
    const db = getDb();
    const votes = this.getVotes(poll.id);
    const members = await getTargetRoleMembers();
    const required = Math.ceil(members.length * config.bot.dateVoteThreshold);

    const counts = {
      fri: votes.filter((v) => v.vote_fri).length,
      sat: votes.filter((v) => v.vote_sat).length,
      sun: votes.filter((v) => v.vote_sun).length,
    };

    const best = DAYS.reduce((a, b) => (counts[a] >= counts[b] ? a : b));
    if (counts[best] < required) {
      db.prepare(
        "UPDATE weekly_polls SET status = 'finished', updated_at = ? WHERE id = ?"
      ).run(now(), poll.id);
      logger.info(`Poll ${poll.poll_id}: no date reached threshold, cancelled`);
      return { decided: false };
    }

    const { fri, sat, sun } = getWeekDates(new Date(poll.week_start));
    const dateMap = { fri, sat, sun };
    const decidedDate = dateMap[best];

    // Time deadline: decided date at 18:00 JST
    const timeDeadline = new Date(decidedDate);
    timeDeadline.setHours(18, 0, 0, 0);

    db.prepare(
      `UPDATE weekly_polls SET status = 'date_decided', decided_date = ?, time_deadline = ?, updated_at = ? WHERE id = ?`
    ).run(decidedDate.toISOString().split('T')[0], timeDeadline.toISOString(), now(), poll.id);

    logger.info(`Poll ${poll.poll_id}: decided date = ${best} (${counts[best]} votes)`);
    return { decided: true, day: best, date: decidedDate, counts };
  }

  // Close time voting and schedule server start
  async closeTimeVoting(poll) {
    const db = getDb();
    const votes = this.getVotes(poll.id);

    const counts = {};
    for (const h of HOURS) {
      counts[h] = votes.filter((v) => v[`vote_${h}`]).length;
    }

    const bestHour = HOURS.reduce((a, b) => (counts[a] >= counts[b] ? a : b));

    const startDate = new Date(poll.decided_date);
    startDate.setHours(bestHour, 0, 0, 0);

    db.prepare(
      `UPDATE weekly_polls SET status = 'scheduled', decided_hour = ?, updated_at = ? WHERE id = ?`
    ).run(bestHour, now(), poll.id);

    logger.info(`Poll ${poll.poll_id}: scheduled at ${startDate.toISOString()}`);
    return { scheduledAt: startDate, hour: bestHour };
  }

  markRunning(pollId) {
    getDb()
      .prepare("UPDATE weekly_polls SET status = 'running', updated_at = ? WHERE poll_id = ?")
      .run(now(), pollId);
  }

  markFinished(pollId) {
    getDb()
      .prepare("UPDATE weekly_polls SET status = 'finished', updated_at = ? WHERE poll_id = ?")
      .run(now(), pollId);
  }
}

module.exports = new PollManager();
