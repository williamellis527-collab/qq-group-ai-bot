import { randomInt } from 'node:crypto';

export const rpgPlayers = new Map();

const CLASSES = {
  '剑士': { emoji: '⚔️', stats: { 力量: 12, 智力: 5, 体质: 10, 敏捷: 7, 幸运: 6 }, growth: ['力量', '体质'] , desc: '攻守均衡，擅长近战。' },
  '魔法师': { emoji: '🔮', stats: { 力量: 4, 智力: 14, 体质: 6, 敏捷: 7, 幸运: 9 }, growth: ['智力', '幸运'], desc: '高智力，擅长魔法与爆发。' },
  '弓箭手': { emoji: '🏹', stats: { 力量: 9, 智力: 7, 体质: 7, 敏捷: 13, 幸运: 8 }, growth: ['敏捷', '力量'], desc: '敏捷灵活，擅长远程攻击。' },
  '牧师': { emoji: '✨', stats: { 力量: 5, 智力: 12, 体质: 11, 敏捷: 6, 幸运: 10 }, growth: ['智力', '体质'], desc: '治疗与辅助能力出色。' },
  '刺客': { emoji: '🗡️', stats: { 力量: 10, 智力: 6, 体质: 6, 敏捷: 14, 幸运: 8 }, growth: ['敏捷', '幸运'], desc: '速度极快，擅长暴击。' },
  '圣骑士': { emoji: '🛡️', stats: { 力量: 9, 智力: 8, 体质: 14, 敏捷: 5, 幸运: 8 }, growth: ['体质', '力量'], desc: '防御坚韧，是可靠的守护者。' }
};

function playerKey(groupId, userId) { return `${groupId}:${userId}`; }
function xpNeeded(level) { return 100 + (level - 1) * 50; }
function titleFor(level) {
  if (level >= 50) return '🌟 传说中的勇者';
  if (level >= 30) return '🐉 屠龙英雄';
  if (level >= 20) return '💎 荣耀冒险家';
  if (level >= 10) return '⚔️ 资深冒险者';
  if (level >= 5) return '🧭 见习冒险家';
  return '🌱 初出茅庐';
}
function gainXp(player, amount) {
  player.xp += amount;
  const messages = [];
  while (player.level < 50 && player.xp >= xpNeeded(player.level)) {
    player.xp -= xpNeeded(player.level);
    player.level += 1;
    player.gold += 5;
    const growth = CLASSES[player.className].growth;
    player.stats[growth[0]] += 2;
    player.stats[growth[1]] += 1;
    messages.push(`🎉 升到 Lv.${player.level}！${growth[0]} +2，${growth[1]} +1，金币 +5。`);
  }
  player.title = titleFor(player.level);
  if (player.level >= 50) player.xp = Math.min(player.xp, xpNeeded(50) - 1);
  return messages;
}
function profileText(player) {
  const classInfo = CLASSES[player.className];
  return `🧙 ${player.displayName} 的冒险者档案
${classInfo.emoji} 职业：${player.className}　Lv.${player.level}
🏅 称号：${player.title}
✨ 经验：${player.xp}/${xpNeeded(player.level)}
💰 金币：${player.gold}

📊 角色属性
⚔️ 力量：${player.stats.力量}　🔮 智力：${player.stats.智力}
❤️ 体质：${player.stats.体质}　💨 敏捷：${player.stats.敏捷}
🍀 幸运：${player.stats.幸运}

📅 创建日期：${player.createdAt.slice(0, 10)}
哼，继续努力升级吧！别、别让我失望了哦。`;
}

export function handleRpgCommand({ groupId, userId, displayName, command, arg = '' }) {
  if (!groupId || !userId) return 'RPG 身份系统只能在群聊中使用哦。';
  const key = playerKey(groupId, userId);
  let player = rpgPlayers.get(key);
  const save = () => rpgPlayers.set(key, player);

  if (command === 'RPG帮助') {
    return `🌸 群友 RPG 身份系统
/创建角色 职业 —— 创建冒险者（六选一）
/RPG职业 —— 查看职业介绍
/我的角色 —— 查看等级、经验、属性和称号
/RPG签到 —— 每日领取 RPG 经验与金币
/RPG排行榜 —— 查看本群冒险者排名

世界按群独立，每位群友在不同群有独立角色。普通积分与 RPG 金币分开计算。`;
  }
  if (command === 'RPG职业') {
    return `🌟 可选职业（创建后暂不可更换）
${Object.entries(CLASSES).map(([name, info]) => `${info.emoji} ${name}：${info.desc}`).join('\n')}

使用「/创建角色 职业名」创建，例如：/创建角色 剑士`;
  }
  if (command === '创建角色') {
    if (player) return `你已经创建过角色啦！\n${profileText(player)}`;
    const className = arg.trim().replace(/^职业[：: ]*/, '');
    if (!CLASSES[className]) return '请先选择职业：剑士、魔法师、弓箭手、牧师、刺客、圣骑士。\n发送「/RPG职业」查看职业介绍，再用「/创建角色 职业名」创建。';
    player = {
      groupId, userId, displayName: String(displayName || '无名冒险者').slice(0, 40),
      className, level: 1, xp: 0, gold: 30,
      stats: { ...CLASSES[className].stats },
      title: titleFor(1), createdAt: new Date().toISOString(), lastCheckin: null
    };
    save();
    return `🎊 冒险者注册成功！\n${profileText(player)}\n\n初始赠送 30 金币。发送「/RPG签到」开始你的冒险吧！`;
  }
  if (command === 'RPG排行榜') {
    const ranking = [...rpgPlayers.values()]
      .filter(item => item.groupId === groupId)
      .sort((a, b) => b.level - a.level || b.xp - a.xp || b.gold - a.gold)
      .slice(0, 10);
    if (!ranking.length) return '本群还没有冒险者。发送「/创建角色 职业名」加入 RPG 世界吧！';
    return `🏆 本群冒险者排行榜\n${ranking.map((item, index) => `${index + 1}. ${item.displayName}｜Lv.${item.level} ${item.className}｜${item.title}`).join('\n')}`;
  }
  if (!player) return '你还没有创建 RPG 角色哦！先发送「/RPG职业」选择职业，再发送「/创建角色 职业名」。';
  if (command === '我的角色') return profileText(player);
  if (command === 'RPG签到') {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    if (player.lastCheckin === today) return `今天已经领取过 RPG 签到了！\n💰 当前金币：${player.gold}\n✨ 当前经验：${player.xp}/${xpNeeded(player.level)}`;
    player.lastCheckin = today;
    player.gold += 15;
    const levelMessages = gainXp(player, 20);
    save();
    return `📜 RPG 每日签到成功！\n✨ 经验 +20\n💰 金币 +15\n${levelMessages.join('\n')}\n\n当前：Lv.${player.level}｜${player.xp}/${xpNeeded(player.level)} EXP｜${player.gold} 金币`;
  }
  return null;
}
