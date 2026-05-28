'use strict';

const DAY_NAMES = { fri: '金曜', sat: '土曜', sun: '日曜' };
const HOUR_LABELS = { 19: '19:00', 20: '20:00', 21: '21:00', 22: '22:00' };

function formatDay(key) {
  return DAY_NAMES[key] || key;
}

function formatHour(hour) {
  return HOUR_LABELS[hour] || `${hour}:00`;
}

function formatTimestamp(isoStr) {
  if (!isoStr) return '不明';
  return new Date(isoStr).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
}

function formatUptime(startedAt) {
  if (!startedAt) return '-';
  const ms = Date.now() - new Date(startedAt).getTime();
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}時間${m}分`;
}

module.exports = { formatDay, formatHour, formatTimestamp, formatUptime };
