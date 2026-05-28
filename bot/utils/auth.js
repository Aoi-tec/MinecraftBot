'use strict';

const config = require('../config/defaultConfig');
const logger = require('./logger');

// Verify X-Bridge-Secret and X-Server-Id headers from Jar requests
function verifyBridgeRequest(req, res) {
  const secret = req.headers['x-bridge-secret'];
  const serverId = req.headers['x-server-id'];

  if (!config.bridgeSharedSecret) {
    logger.error('BRIDGE_SHARED_SECRET is not configured');
    res.status(500).json({ error: 'Server misconfiguration' });
    return false;
  }

  if (secret !== config.bridgeSharedSecret) {
    logger.warn('Bridge request rejected: invalid shared secret from', req.ip);
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }

  if (serverId !== config.minecraft.serverId) {
    logger.warn('Bridge request rejected: unknown serverId', serverId);
    res.status(403).json({ error: 'Forbidden' });
    return false;
  }

  return true;
}

// Check if a guild member has admin role
function isAdmin(member) {
  if (!member) return false;
  if (!config.discord.adminRoleId) return false;
  return member.roles.cache.has(config.discord.adminRoleId);
}

// Check if a guild member has target role (for voting)
function isTargetRole(member) {
  if (!member) return false;
  if (!config.discord.targetRoleId) return false;
  return member.roles.cache.has(config.discord.targetRoleId);
}

module.exports = { verifyBridgeRequest, isAdmin, isTargetRole };
