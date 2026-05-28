'use strict';

const { isAdmin, isTargetRole } = require('../utils/auth');
const pollManager = require('../modules/PollManager');
const serverManager = require('../modules/ServerManager');
const linkManager = require('../modules/LinkManager');
const dashboardManager = require('../modules/DashboardManager');
const { buildPollEmbed, buildPollDateButtons, buildServerStatusEmbed, buildServerControlButtons } =
  require('../utils/embedBuilders');
const { getTargetRoleMembers } = require('../core/discordClient');
const config = require('../config/defaultConfig');
const logger = require('../utils/logger');

const POLL_VOTE_FIELDS = {
  fri: 'vote_fri',
  sat: 'vote_sat',
  sun: 'vote_sun',
  h19: 'vote_19',
  h20: 'vote_20',
  h21: 'vote_21',
  h22: 'vote_22',
};

async function handleInteraction(interaction) {
  if (!interaction.isButton()) return;

  const id = interaction.customId;

  // Poll vote buttons: poll_fri_<pollId>, poll_h19_<pollId>, etc.
  if (id.startsWith('poll_')) {
    await handlePollButton(interaction);
    return;
  }

  // Server control buttons
  if (id.startsWith('server_')) {
    await handleServerButton(interaction);
    return;
  }

  // Account link button
  if (id === 'link_generate') {
    await handleLinkGenerate(interaction);
    return;
  }
}

async function handlePollButton(interaction) {
  await interaction.deferReply({ ephemeral: true });

  if (!isTargetRole(interaction.member)) {
    return interaction.editReply({ content: '❌ 投票権限がありません' });
  }

  const id = interaction.customId;
  const parts = id.split('_');
  // Format: poll_<key>_<pollId>
  const key = parts[1]; // fri/sat/sun/h19/h20/h21/h22/check
  const pollId = parts.slice(2).join('_');

  if (key === 'check') {
    return handlePollCheck(interaction, pollId);
  }

  const field = POLL_VOTE_FIELDS[key];
  if (!field) {
    return interaction.editReply({ content: '❌ 不明なボタン' });
  }

  await pollManager.toggleVote(pollId, interaction.user.id, field);

  // Update the main poll message
  const poll = pollManager.getActivePoll();
  if (poll) {
    const votes = pollManager.getVotes(poll.id);
    const members = await getTargetRoleMembers();
    const embed = buildPollEmbed(poll, votes, members.length);
    const userVote = pollManager.getUserVote(poll.id, interaction.user.id);
    const rows = buildPollDateButtons(pollId, userVote);
    try {
      await interaction.message.edit({ embeds: [embed], components: rows });
    } catch (_) {}
  }

  return interaction.editReply({ content: '✅ 投票を更新しました' });
}

async function handlePollCheck(interaction, pollId) {
  const poll = pollManager.getActivePoll();
  if (!poll || poll.poll_id !== pollId) {
    return interaction.editReply({ content: '投票が見つかりません' });
  }

  const vote = pollManager.getUserVote(poll.id, interaction.user.id);
  if (!vote) {
    return interaction.editReply({ content: '📋 まだ投票していません' });
  }

  const days = [
    vote.vote_fri ? '金曜' : null,
    vote.vote_sat ? '土曜' : null,
    vote.vote_sun ? '日曜' : null,
  ].filter(Boolean);

  const hours = [
    vote.vote_19 ? '19:00' : null,
    vote.vote_20 ? '20:00' : null,
    vote.vote_21 ? '21:00' : null,
    vote.vote_22 ? '22:00' : null,
  ].filter(Boolean);

  const msg =
    `📋 **あなたの投票**\n` +
    `参加可能日: ${days.length ? days.join(', ') : 'なし'}\n` +
    `参加可能時間: ${hours.length ? hours.join(', ') : 'なし'}`;

  return interaction.editReply({ content: msg });
}

async function handleServerButton(interaction) {
  const id = interaction.customId;

  if (id === 'server_refresh') {
    await interaction.deferReply({ ephemeral: true });
    await serverManager.syncStatus();
    await dashboardManager.update();
    return interaction.editReply({ content: '✅ 状態を更新しました' });
  }

  // Admin-only actions
  await interaction.deferReply({ ephemeral: true });
  if (!isAdmin(interaction.member)) {
    return interaction.editReply({ content: '❌ 管理者権限が必要です' });
  }

  try {
    if (id === 'server_start') {
      await interaction.editReply({ content: '⏳ サーバーを起動しています...' });
      await serverManager.start();
      await dashboardManager.update();
      await interaction.editReply({ content: '✅ サーバーを起動しました' });
    } else if (id === 'server_stop') {
      await interaction.editReply({ content: '⏳ サーバーを停止しています...' });
      await serverManager.stop();
      await dashboardManager.update();
      await interaction.editReply({ content: '✅ サーバーを停止しました' });
    } else if (id === 'server_restart') {
      await interaction.editReply({ content: '⏳ サーバーを再起動しています...' });
      await serverManager.restart();
      await dashboardManager.update();
      await interaction.editReply({ content: '✅ サーバーを再起動しました' });
    }
  } catch (err) {
    logger.error('Server control error:', err);
    await interaction.editReply({ content: `❌ エラー: ${err.message}` });
  }
}

async function handleLinkGenerate(interaction) {
  await interaction.deferReply({ ephemeral: true });

  if (!config.features.accountLink) {
    return interaction.editReply({ content: '❌ アカウント連携機能は無効です' });
  }

  const existing = linkManager.getLink(interaction.user.id);
  if (existing) {
    return interaction.editReply({
      content: `✅ すでに連携済みです: **${existing.mc_username}** (UUID: \`${existing.mc_uuid}\`)`,
    });
  }

  const code = linkManager.issueCode(interaction.user.id);
  return interaction.editReply({
    content:
      `🔗 **Minecraftアカウント連携**\n` +
      `Minecraftで以下のコマンドを実行してください（有効期限: 10分）\n\n` +
      `\`/link ${code}\``,
  });
}

module.exports = { handleInteraction };
