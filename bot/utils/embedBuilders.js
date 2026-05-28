'use strict';

const { EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { formatDay, formatHour, formatTimestamp, formatUptime } = require('./formatters');

const STATUS_COLORS = {
  stopped: 0xff4444,
  starting: 0xffaa00,
  running: 0x44ff44,
  stopping: 0xffaa00,
  unknown: 0x888888,
};

const STATUS_LABELS = {
  stopped: '停止中',
  starting: '起動中',
  running: '稼働中',
  stopping: '停止処理中',
  unknown: '不明',
};

function buildPollEmbed(poll, votes, targetMemberCount) {
  const totalVoters = votes.length;
  const required = Math.ceil(targetMemberCount * 0.8);

  const countFor = (field) => votes.filter((v) => v[field] === 1).length;
  const fri = countFor('vote_fri');
  const sat = countFor('vote_sat');
  const sun = countFor('vote_sun');
  const h19 = countFor('vote_19');
  const h20 = countFor('vote_20');
  const h21 = countFor('vote_21');
  const h22 = countFor('vote_22');

  const embed = new EmbedBuilder()
    .setTitle('📅 今週のMinecraftサーバー開催投票')
    .setColor(0x5865f2)
    .addFields(
      {
        name: '参加可能日 (複数選択可)',
        value: `金曜: ${fri}票  土曜: ${sat}票  日曜: ${sun}票`,
      },
      {
        name: '参加可能時間 (複数選択可)',
        value: `19:00: ${h19}票  20:00: ${h20}票  21:00: ${h21}票  22:00: ${h22}票`,
      },
      {
        name: '状況',
        value: `投票者: ${totalVoters}人 / 開催確定に必要: ${required}票`,
      }
    )
    .setFooter({ text: `投票締切: ${formatTimestamp(poll.date_deadline)}` })
    .setTimestamp();

  return embed;
}

function buildPollDateButtons(pollId, userVotes) {
  const days = [
    { id: `poll_fri_${pollId}`, label: '金曜', key: 'vote_fri' },
    { id: `poll_sat_${pollId}`, label: '土曜', key: 'vote_sat' },
    { id: `poll_sun_${pollId}`, label: '日曜', key: 'vote_sun' },
  ];

  const row1 = new ActionRowBuilder().addComponents(
    ...days.map((d) =>
      new ButtonBuilder()
        .setCustomId(d.id)
        .setLabel(d.label)
        .setStyle(userVotes?.[d.key] ? ButtonStyle.Primary : ButtonStyle.Secondary)
    )
  );

  const hourBtns = [19, 20, 21, 22].map((h) =>
    new ButtonBuilder()
      .setCustomId(`poll_h${h}_${pollId}`)
      .setLabel(`${h}:00`)
      .setStyle(userVotes?.[`vote_${h}`] ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(...hourBtns);

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`poll_check_${pollId}`)
      .setLabel('自分の投票を確認・修正')
      .setStyle(ButtonStyle.Secondary)
  );

  return [row1, row2, row3];
}

function buildServerStatusEmbed(state, metrics) {
  const status = state?.status || 'unknown';
  const color = STATUS_COLORS[status] ?? STATUS_COLORS.unknown;
  const label = STATUS_LABELS[status] ?? '不明';

  const embed = new EmbedBuilder()
    .setTitle('🖥️ Minecraft Server Control')
    .setColor(color)
    .addFields({ name: '状態', value: label, inline: true });

  if (state?.scheduled_start) {
    embed.addFields({
      name: '次回起動予定',
      value: formatTimestamp(state.scheduled_start),
      inline: true,
    });
  }

  if (state?.started_at) {
    embed.addFields({ name: '稼働時間', value: formatUptime(state.started_at), inline: true });
  }

  if (metrics && status === 'running') {
    const tps = metrics.tps != null ? metrics.tps.toFixed(1) : '-';
    const mspt = metrics.mspt != null ? metrics.mspt.toFixed(2) : '-';
    const players = metrics.players != null ? metrics.players : '-';
    embed.addFields({
      name: 'メトリクス',
      value: `TPS: ${tps} | MSPT: ${mspt}ms | プレイヤー: ${players}人`,
    });
  }

  embed.setTimestamp();
  return embed;
}

function buildServerControlButtons(isAdminUser, status) {
  const canStart = status === 'stopped' || status === 'unknown';
  const canStop = status === 'running' || status === 'starting';

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('server_start')
      .setLabel('起動')
      .setStyle(ButtonStyle.Success)
      .setDisabled(!isAdminUser || !canStart),
    new ButtonBuilder()
      .setCustomId('server_stop')
      .setLabel('停止')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(!isAdminUser || !canStop),
    new ButtonBuilder()
      .setCustomId('server_restart')
      .setLabel('再起動')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(!isAdminUser || !canStop),
    new ButtonBuilder()
      .setCustomId('server_refresh')
      .setLabel('状態更新')
      .setStyle(ButtonStyle.Secondary)
  );

  return [row];
}

module.exports = {
  buildPollEmbed,
  buildPollDateButtons,
  buildServerStatusEmbed,
  buildServerControlButtons,
};
