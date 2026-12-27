import { randomInt } from 'node:crypto';

export const rpgPlayers = new Map();

const CLASSES = {
  '剑士': { emoji: '⚔️', stats: { 力量: 12, 智力: 5, 体质: 10, 敏捷: 7, 幸运: 6 }, growth: ['力量', '体质'], desc: '攻守均衡，擅长近战。' },
  '魔法师': { emoji: '🔮', stats: { 力量: 4, 智力: 14, 体质: 6, 敏捷: 7, 幸运: 9 }, growth: ['智力', '幸运'], desc: '高智力，擅长魔法与爆发。' },
  '弓箭手': { emoji: '🏹', stats: { 力量: 9, 智力: 7, 体质: 7, 敏捷: 13, 幸运: 8 }, growth: ['敏捷', '力量'], desc: '敏捷灵活，擅长远程攻击。' },
  '牧师': { emoji: '✨', stats: { 力量: 5, 智力: 12, 体质: 11, 敏捷: 6, 幸运: 10 }, growth: ['智力', '体质'], desc: '治疗与辅助能力出色。' },
  '刺客': { emoji: '🗡️', stats: { 力量: 10, 智力: 6, 体质: 6, 敏捷: 14, 幸运: 8 }, growth: ['敏捷', '幸运'], desc: '速度极快，擅长暴击。' },
  '圣骑士': { emoji: '🛡️', stats: { 力量: 9, 智力: 8, 体质: 14, 敏捷: 5, 幸运: 8 }, growth: ['体质', '力量'], desc: '防御坚韧，是可靠的守护者。' }
};

const CLASS_SKILLS = {
  '剑士': [
    { name: '破军斩', unlock: 1, type: '主动', desc: '挥剑猛攻，对单体敌人造成强力伤害。' },
    { name: '铁壁架势', unlock: 5, type: '被动', desc: '稳固架势，受到的伤害降低。' },
    { name: '旋风连斩', unlock: 10, type: '主动', desc: '连续斩击，对多个目标造成伤害。' },
    { name: '勇者意志', unlock: 20, type: '终极', desc: '短时间提升攻击与防御，逆转战局。' }
  ],
  '魔法师': [
    { name: '火球术', unlock: 1, type: '主动', desc: '凝聚火元素，对单体敌人造成魔法伤害。' },
    { name: '魔力护盾', unlock: 5, type: '防御', desc: '生成魔法护盾，抵挡部分伤害。' },
    { name: '冰霜新星', unlock: 10, type: '主动', desc: '释放寒冰冲击，对范围敌人造成伤害并减速。' },
    { name: '星陨术', unlock: 20, type: '终极', desc: '召唤星辰坠落，对全体敌人造成高额魔法伤害。' }
  ],
  '弓箭手': [
    { name: '精准射击', unlock: 1, type: '主动', desc: '瞄准弱点，造成稳定的远程伤害。' },
    { name: '迅捷步伐', unlock: 5, type: '被动', desc: '提升闪避能力，更容易避开攻击。' },
    { name: '箭雨', unlock: 10, type: '主动', desc: '向空中齐射，对多个敌人造成伤害。' },
    { name: '猎风连矢', unlock: 20, type: '终极', desc: '射出追风连矢，连续打击敌方要害。' }
  ],
  '牧师': [
    { name: '治愈术', unlock: 1, type: '主动', desc: '凝聚圣光，为自己或队友恢复生命。' },
    { name: '圣光庇护', unlock: 5, type: '防御', desc: '施加祝福护盾，吸收部分伤害。' },
    { name: '净化之光', unlock: 10, type: '主动', desc: '净化负面状态，并为队友提供恢复。' },
    { name: '天使降临', unlock: 20, type: '终极', desc: '召唤神圣之力，大幅治疗并守护全队。' }
  ],
  '刺客': [
    { name: '影袭', unlock: 1, type: '主动', desc: '瞬身突袭，攻击敌人的要害。' },
    { name: '致命直觉', unlock: 5, type: '被动', desc: '提高暴击概率，寻找敌人破绽。' },
    { name: '烟幕步', unlock: 10, type: '防御', desc: '化入烟影，短暂提升闪避能力。' },
    { name: '暗影处决', unlock: 20, type: '终极', desc: '从暗影中发动致命一击，对残血目标更有效。' }
  ],
  '圣骑士': [
    { name: '圣盾猛击', unlock: 1, type: '主动', desc: '以圣盾重击敌人，并稳固自身防御。' },
    { name: '守护誓约', unlock: 5, type: '被动', desc: '提升生命与防御，成为队伍坚盾。' },
    { name: '圣光壁垒', unlock: 10, type: '防御', desc: '展开神圣屏障，保护自己与队友。' },
    { name: '裁决之光', unlock: 20, type: '终极', desc: '释放神圣裁决，对敌人造成伤害并守护队友。' }
  ]
};

export function getClassSkills(className, level = 1) {
  return (CLASS_SKILLS[className] || []).map(skill => ({
    ...skill,
    unlocked: level >= skill.unlock
  }));
}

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
  const skills = getClassSkills(player.className, player.level)
    .map(skill => `${skill.unlocked ? '🟢' : '🔒'} Lv.${skill.unlock} ${skill.name}（${skill.type}）${skill.unlocked ? '' : '｜尚未解锁'}`).join('\n');
  return `🧙 ${player.displayName} 的冒险者档案
${classInfo.emoji} 职业：${player.className}　Lv.${player.level}
🏅 称号：${player.title}
✨ 经验：${player.xp}/${xpNeeded(player.level)}
💰 金币：${player.gold}

📊 角色属性
⚔️ 力量：${player.stats.力量}　🔮 智力：${player.stats.智力}
❤️ 体质：${player.stats.体质}　💨 敏捷：${player.stats.敏捷}
🍀 幸运：${player.stats.幸运}

✨ 职业技能
${skills}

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
/RPG职业 —— 查看职业和技能介绍
/我的角色 —— 查看角色属性、技能和角色卡
/RPG角色卡 —— 重新生成角色卡
/RPG签到 —— 每日领取 RPG 经验与金币
/RPG排行榜 —— 查看本群冒险者排名

技能按等级逐步解锁：Lv.1、Lv.5、Lv.10、Lv.20。世界按群独立，普通积分与 RPG 金币分开计算。`;
  }
  if (command === 'RPG职业') {
    return `🌟 可选职业（创建后暂不可更换）
${Object.entries(CLASSES).map(([name, info]) => {
      const skills = getClassSkills(name).map(skill => `${skill.name}（Lv.${skill.unlock}）`).join('、');
      return `${info.emoji} ${name}：${info.desc}\n　技能：${skills}`;
    }).join('\n')}
\n使用「/创建角色 职业名」创建，例如：/创建角色 剑士`;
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
