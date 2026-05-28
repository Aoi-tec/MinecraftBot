'use strict';

const crypto = require('crypto');
const { getDb, now } = require('../db/database');
const logger = require('../utils/logger');

// Base32 alphabet (A-Z, 2-9, no 0/1/O/I for readability)
const BASE32_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAIL = 3;

function generateCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  return Array.from(bytes)
    .map((b) => BASE32_CHARS[b % BASE32_CHARS.length])
    .join('');
}

class LinkManager {
  // Called from Discord: generate a code for a discord user
  issueCode(discordId) {
    const db = getDb();
    const code = generateCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const createdAt = now();

    // Upsert: one active code per discord user
    db.prepare(
      `INSERT INTO link_codes (discord_id, code, expires_at, fail_count, created_at)
       VALUES (?, ?, ?, 0, ?)
       ON CONFLICT(discord_id) DO UPDATE SET
         code = excluded.code,
         expires_at = excluded.expires_at,
         fail_count = 0,
         created_at = excluded.created_at`
    ).run(discordId, code, expiresAt, createdAt);

    logger.info(`Link code issued for Discord ${discordId}: ${code}`);
    return code;
  }

  // Called from Minecraft via API: verify code and link accounts
  verifyAndLink(mcUuid, mcUsername, code) {
    const db = getDb();
    const row = db.prepare('SELECT * FROM link_codes WHERE code = ?').get(code);

    if (!row) {
      return { success: false, reason: 'invalid_code' };
    }

    if (new Date(row.expires_at) < new Date()) {
      db.prepare('DELETE FROM link_codes WHERE id = ?').run(row.id);
      return { success: false, reason: 'expired' };
    }

    if (row.fail_count >= MAX_FAIL) {
      db.prepare('DELETE FROM link_codes WHERE id = ?').run(row.id);
      return { success: false, reason: 'max_fails_exceeded' };
    }

    // Check for existing link conflicts
    const existingByUuid = db
      .prepare('SELECT * FROM account_links WHERE mc_uuid = ?')
      .get(mcUuid);
    if (existingByUuid && existingByUuid.discord_id !== row.discord_id) {
      return { success: false, reason: 'uuid_already_linked' };
    }

    const existingByDiscord = db
      .prepare('SELECT * FROM account_links WHERE discord_id = ?')
      .get(row.discord_id);
    if (existingByDiscord && existingByDiscord.mc_uuid !== mcUuid) {
      return { success: false, reason: 'discord_already_linked' };
    }

    // Perform link
    db.prepare(
      `INSERT INTO account_links (discord_id, mc_uuid, mc_username, linked_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(discord_id) DO UPDATE SET
         mc_uuid = excluded.mc_uuid,
         mc_username = excluded.mc_username,
         linked_at = excluded.linked_at
       ON CONFLICT(mc_uuid) DO UPDATE SET
         discord_id = excluded.discord_id,
         mc_username = excluded.mc_username,
         linked_at = excluded.linked_at`
    ).run(row.discord_id, mcUuid, mcUsername, now());

    db.prepare('DELETE FROM link_codes WHERE id = ?').run(row.id);
    logger.info(`Account linked: Discord ${row.discord_id} <-> MC ${mcUuid} (${mcUsername})`);

    return { success: true, discordId: row.discord_id };
  }

  incrementFail(code) {
    const db = getDb();
    db.prepare('UPDATE link_codes SET fail_count = fail_count + 1 WHERE code = ?').run(code);
    const row = db.prepare('SELECT fail_count FROM link_codes WHERE code = ?').get(code);
    if (row && row.fail_count >= MAX_FAIL) {
      db.prepare('DELETE FROM link_codes WHERE code = ?').run(code);
    }
  }

  getLink(discordId) {
    return getDb().prepare('SELECT * FROM account_links WHERE discord_id = ?').get(discordId);
  }

  getLinkByUuid(mcUuid) {
    return getDb().prepare('SELECT * FROM account_links WHERE mc_uuid = ?').get(mcUuid);
  }

  updateUsername(mcUuid, mcUsername) {
    getDb()
      .prepare('UPDATE account_links SET mc_username = ? WHERE mc_uuid = ?')
      .run(mcUsername, mcUuid);
  }
}

module.exports = new LinkManager();
