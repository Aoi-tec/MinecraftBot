'use strict';

const RCON_MAX_BYTES = 1446;

// Remove control chars, C1 chars, Minecraft §X format codes, newlines
function sanitizeChat(text) {
  if (typeof text !== 'string') return '';

  let s = text
    // Minecraft format codes §X
    .replace(/§./g, '')
    // Newlines and carriage returns
    .replace(/[\r\n]/g, '')
    // ASCII control chars U+0000-U+001F and U+007F
    .replace(/[\x00-\x1F\x7F]/g, '')
    // C1 control chars U+0080-U+009F
    .replace(/[\x80-\x9F]/g, '');

  return s;
}

// Sanitize a Discord message before sending to Minecraft via RCON
function sanitizeForRcon(text) {
  let s = sanitizeChat(text);

  // Prevent command injection: prefix "/" messages with a space
  if (s.startsWith('/')) {
    s = ' ' + s;
  }

  // Enforce RCON packet size limit
  const buf = Buffer.from(s, 'utf8');
  if (buf.byteLength > RCON_MAX_BYTES) {
    s = buf.slice(0, RCON_MAX_BYTES).toString('utf8');
    // Trim potentially broken multibyte char at the end
    s = s.replace(/[�]$/, '');
  }

  return s;
}

// Sanitize a Minecraft chat message before posting to Discord
function sanitizeForDiscord(text) {
  return sanitizeChat(text);
}

module.exports = { sanitizeForRcon, sanitizeForDiscord };
