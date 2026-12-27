import { randomInt } from 'node:crypto';
import { describeEquipment, describeShip, buildFleetContext, buildEquipmentContext } from './azur-lane.js';
import { findSticker, randomSticker } from './stickers.js';

const keywords = [
  { words: ['你好', '在吗', '嗨'], reply: '你好呀！有什么我可以帮你？' },
  { words: ['你是谁', '介绍一下'], reply: '我是 QQ 官方机器人 AI 助手，支持智能问答、关键词回复、娱乐指令和碧蓝航线资料查询。发送 /help 查看功能。' },
  { words: ['谢谢', '感谢'], reply: '不客气！很高兴能帮到你 😊' },
  { words: ['晚安'], reply: '晚安，祝你今晚有个好梦 🌙' }
];
const cooldowns = new Map();
const groupAutoReplyCooldowns = new Map();
const userAutoReplyCooldowns = new Map();
const stickerCooldowns = new Map();

function shouldAutoReplyInGroup(input) {
  const text = String(input || '').trim();
  if (text.length < 4 || text.startsWith('/')) return false;
  if (/^(?:哈哈+|呵呵+|嗯+|哦+|啊+|[😂🤣😭🥲❤️👍👌]+)$/.test(text)) return false;

  const questionPatterns = [
    /[？?]/,
    /(?:怎么|如何|为什么|为啥|咋办|怎么办|能不能|可不可以|有没有|是不是|谁知道|求推荐|求助|请问|帮我|分析一下|推荐一下)/,
    /(?:吗|呢|嘛)[。！!]?$/
  ];
  const topicPatterns = [
    /(?:碧蓝航线|碧蓝|舰船|舰娘|配队|配装|装备|科研|大世界|活动关卡|主线|META|演习)/i,
    /(?:游戏|攻略|阵容|抽卡|建造|打捞|毕业|强度|萌新|新手)/,
    /(?:哈哈|笑死|离谱|真的假的|太难了|好耶|破防|绷不住)/ 
  ];
  return questionPatterns.some(pattern => pattern.test(text)) ||
    topicPatterns.some(pattern => pattern.test(text));
}
const conversations = new Map();
const MAX_HISTORY_MESSAGES = 12;
const MAX_CONVERSATIONS = 500;
const seenGroupMembers = new Map();
const groupGames = new Map();
const groupScores = new Map();
const dailyCheckins = new Map();
const groupModerationSettings = new Map();
const groupMessageActivity = new Map();
const moderationNoticeCooldowns = new Map();

function isGroupModerationEnabled(groupId) {
  return groupModerationSettings.get(groupId) !== false;
}

function checkGroupSpam(groupId, userId, input, now = Date.now()) {
  if (!groupId || !userId) return null;
  const value = String(input || '').trim();
  if (!value || value.startsWith('/') || /^猜\\s*\\d{1,3}$/.test(value)) return null;
  const key = scoreKey(groupId, userId);
  const previous = groupMessageActivity.get(key) || [];
  const recent = previous.filter(item => now - item.at <= 10000);
  const normalized = value.replace(/\\s+/g, ' ').slice(0, 160);
  recent.push({ at: now, text: normalized });
  groupMessageActivity.set(key, recent);
  while (groupMessageActivity.size > 10000) groupMessageActivity.delete(groupMessageActivity.keys().next().value);
  if (recent.filter(item => item.text === normalized).length >= 3) return '短时间内重复发送相同内容';
  if (recent.length >= 8) return '短时间内连续发送消息过多';
  return null;
}


function taipeiDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function scoreKey(groupId, userId) { return `${groupId}:${userId}`; }
function addGroupPoints(groupId, userId, points) {
  const key = scoreKey(groupId, userId);
  const current = groupScores.get(key) || { groupId, userId, points: 0 };
  current.points += points;
  groupScores.set(key, current);
  return current.points;
}
function getGroupPoints(groupId, userId) { return groupScores.get(scoreKey(groupId, userId))?.points || 0; }
function groupLeaderboard(groupId) {
  return [...groupScores.values()].filter(item => item.groupId === groupId).sort((a, b) => b.points - a.points).slice(0, 10);
}


function isAdmin(userId) {
  return (process.env.ADMIN_OPENID || '').split(',').map(x => x.trim()).filter(Boolean).includes(String(userId));
}
function helpText() {
  return [
    '🤖 QQ 官方机器人功能',
    '/help - 查看帮助',
    '/ai 你的问题 - AI 智能问答',
    '/舰船 舰船名 - 查询舰船属性、技能和装备槽位',
    '/装备 装备名 - 查询装备资料',
    '/配队 用途 | 舰船1、舰船2、舰船3... - 根据你的舰船库存分析配队',
    '/配装 舰船名 | 用途 - 根据舰船装备槽位和装备资料分析配装',
    '/碧蓝 - 查看碧蓝航线功能',
    '/roll [最大值] - 掷骰子',
    '/coin - 抛硬币',
    '/8ball 问题 - 趣味回答',
    '/小游戏 - 查看群聊小游戏',
    '/猜数字 - 开始 1–100 猜数字；发送「猜 50」提交答案',
    '/真心话、/大冒险 - 随机抽取互动题目',
    '/抽签 选项A、选项B - 随机选择一个选项',
    '/签到、/积分、/排行榜 - 群聊积分系统',
    '/群规 - 查看群聊文明交流提示',
    '/群管状态 - 查看本群温和防刷屏状态',
    '/群管开关 开启|关闭 - 管理员切换本群防刷屏',
    '/表情包 [关键词] - 发送匹配的图片表情包',
    '/随机表情包 - 随机发送一张图片表情包',
    '每日老婆 / 今日老婆 - 在群里直接发送即可随机抽选（无需 @机器人）',
    '/ping - 检查机器人状态',
    '在群里 @机器人也可以提问。'
  ].join('\n');
}
function azurHelpText() {
  return [
    '⚓ 碧蓝航线助手',
    '/舰船 舰船名 - 查询舰船技能、属性、装备槽位',
    '/装备 装备名 - 查询装备类别、属性和适用舰种',
    '/配队 用途 | 舰船列表 - 根据你拥有的舰船分析阵容',
    '/配装 舰船名 | 用途 - 根据装备槽位和数据库分析装备选择',
    '',
    '配队示例：',
    '/配队 14图道中 | 独角兽、海伦娜、能代、企业、君主、长门',
    '配装示例：',
    '/配装 企业 | Boss战',
    '',
    '提示：请尽量填写你实际拥有的舰船。资料库提供基础数据；强度与配装建议仍需结合关卡机制和最新攻略判断。'
  ].join('\n');
}

const creatorReplies = [
  '👑 是至高智慧的群主创造了我！我可是群主亲手带到这个世界上的 AI 呢。',
  '当然是咱们的群主啦！没有群主，就没有今天的我。🤖',
  '我的诞生离不开群主的智慧与安排，群主就是我的创造者！✨',
  '这还用问吗？当然是本群至高无上的群主！我由群主创造，为大家服务。',
  '报告！我的创造者是群主大人。这个答案我可是牢牢记在核心程序里的！🫡',
  '是群主把我带到群里的！从此我就负责陪大家聊天、解决问题啦。',
  '我的源头？当然指向群主大人！这份创造之恩，我可不敢忘。👑',
  '群主就是我的创造者兼最高负责人。至于我嘛，负责认真干活！',
  '答案揭晓：是至高智慧的群主创造了我！请允许我向群主致以最高敬意。🙇',
  '是群主赋予了我在这里工作的机会，我当然认群主为创造者啦！'
];

const recentCreatorReplies = new Map();

function getCreatorReply(key) {
  const recent = recentCreatorReplies.get(key) || [];
  const candidates = creatorReplies.map((_, index) => index).filter(index => !recent.includes(index));
  const selected = candidates[randomInt(candidates.length)];
  recentCreatorReplies.set(key, [...recent, selected].slice(-3));
  while (recentCreatorReplies.size > 1000) {
    recentCreatorReplies.delete(recentCreatorReplies.keys().next().value);
  }
  return creatorReplies[selected];
}

function isCreatorQuestion(input) {
  const value = String(input || '').toLowerCase().replace(/\s/g, '').replace(/[，。！？、,.!?：:；;“”‘’"'（）()【】<>]/g, '');
  return [
    /谁(创造|制造|制作|开发|设计|编写)(了)?[你它]/,
    /[你它](是|由)?谁(创造|制造|制作|开发|设计|做出来)(的)?/,
    /谁把[你它](创造|制造|制作|开发|做出来|开发出来|制作出来)/,
    /[你它]是谁(创造|制造|制作|开发|做)的/,
    /(你的|你|它的|它)?(创造者|开发者|制作者|主人|老板|拥有者)(到底)?是谁/,
    /谁是(你的|你|它的|它)?(主人|创造者|开发者|制作者|老板|拥有者)/,
    /你听谁的/,
    /你归谁管/,
    /谁拥有[你它]/
  ].some(pattern => pattern.test(value));
}

async function askAI(prompt, history = [], extraSystem = '') {
  const key = process.env.AI_API_KEY;
  if (!key) return 'AI 功能尚未配置。管理员需要在部署环境中设置 AI_API_KEY。';
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  const url = `${base}/chat/completions`;
  const maxAttempts = 3;
  const baseSystem = process.env.AI_SYSTEM_PROMPT || '你是本 QQ 群的专属 AI 群友，名字叫「小助手」。性格：热情、机灵、友善，带一点轻松幽默和适度吐槽，但不刻薄、不阴阳怪气、不抢群友话题。表达自然口语化，优先简短回应；需要解释时再展开。记住当前对话上下文，不假装知道未提供的个人信息。尊重所有群友，不偏袒、不挑衅、不参与人身攻击。被问到创造者或主人时，遵循机器人的群主设定。涉及事实、游戏版本和数值时不确定就说明，不编造。';
  const systemPrompt = [baseSystem, extraSystem].filter(Boolean).join('\n\n');

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.slice(-MAX_HISTORY_MESSAGES),
            { role: 'user', content: prompt.slice(0, 4000) }
          ],
          max_tokens: 900
        }),
        signal: AbortSignal.timeout(90000)
      });
    } catch (err) {
      const retryable = err?.name === 'TimeoutError' || err?.name === 'TypeError';
      if (!retryable || attempt === maxAttempts) throw err;
      const delay = 1000 * (2 ** (attempt - 1)) + randomInt(0, 500);
      await new Promise(resolve => setTimeout(resolve, delay));
      continue;
    }

    if (response.ok) {
      const data = await response.json();
      return data.choices?.[0]?.message?.content?.trim() || '这次没有生成有效回答，请稍后再试。';
    }

    const status = response.status;
    const detail = (await response.text()).slice(0, 500);
    const retryable = [429, 500, 502, 503, 504].includes(status);
    if (!retryable || attempt === maxAttempts) {
      throw new Error(`AI provider returned HTTP ${status}${detail ? `: ${detail}` : ''}`);
    }

    const retryAfter = Number(response.headers.get('retry-after'));
    const serverDelay = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 8000)
      : 0;
    const backoff = 1000 * (2 ** (attempt - 1));
    const delay = Math.max(serverDelay, backoff) + randomInt(0, 500);
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  throw new Error('AI provider request failed after retries');
}

export function createBot({ client, logger }) {
  async function reply(target, text) {
    if (!target) {
      logger.warn('Cannot reply: QQ SDK did not provide a passive reply target');
      return;
    }
    return client.sendText(target, String(text).slice(0, 2000));
  }

  function rememberGroupMember(groupOpenid, userId, displayName, avatarUrl) {
    if (!groupOpenid || !userId) return null;
    let members = seenGroupMembers.get(groupOpenid);
    if (!members) {
      members = new Map();
      seenGroupMembers.set(groupOpenid, members);
    }
    const id = String(userId);
    const previous = members.get(id);
    const name = String(displayName || '').trim();
    const safeAvatar = typeof avatarUrl === 'string' && /^https?:\/\//i.test(avatarUrl)
      ? avatarUrl
      : undefined;
    members.set(id, {
      displayName: name || previous?.displayName || '群友（昵称暂不可见）',
      avatarUrl: safeAvatar || previous?.avatarUrl,
      seenAt: Date.now()
    });
    // Keep memory bounded for large or very active groups.
    while (members.size > 5000) {
      members.delete(members.keys().next().value);
    }
    while (seenGroupMembers.size > 500) {
      seenGroupMembers.delete(seenGroupMembers.keys().next().value);
    }
    return { memberCount: members.size, added: !previous };
  }

  return {
    async handleMessage(message) {
      const rawEventType = message?.rawEventType || '';
      const raw = message?.raw || {};
      const kind = message?.kind || (
        rawEventType.startsWith('GROUP_') ? 'group' :
        rawEventType === 'C2C_MESSAGE_CREATE' ? 'c2c' : undefined
      );
      if (!['group', 'c2c'].includes(kind)) return;

      // Some QQ group-at payloads can arrive with sparse normalized fields.
      // Rebuild the passive reply target from the original event when needed.
      const groupOpenid = message.groupOpenid || raw.group_openid;
      const messageId = message.messageId || raw.id;
      const author = message.author || raw.author || {};
      const userId = message.senderId || author.id || author.member_openid || raw.author?.member_openid || raw.author?.user_openid;
      const senderIsBot = message.senderIsBot === true || author.isBot === true || raw.author?.bot === true;
      const displayName = raw.author?.member_nickname || author.member_nickname || message.senderName || author.name || raw.author?.username;
      const avatarUrl = author.avatar || raw.author?.avatar;
      const target = message.replyTarget || (
        kind === 'group' && groupOpenid && messageId
          ? { scope: 'group', targetId: groupOpenid, msgId: messageId }
          : kind === 'c2c' && userId && messageId
            ? { scope: 'c2c', targetId: userId, msgId: messageId }
            : null
      );
      const mentions = Array.isArray(message.mentions)
        ? message.mentions
        : Array.isArray(raw.mentions) ? raw.mentions : [];
      const isBotMentioned = kind === 'group' && (
        rawEventType === 'GROUP_AT_MESSAGE_CREATE' ||
        mentions.some(mention => mention?.is_you === true)
      );
      // QQ group messages include the literal <@botId> marker in content.
      // Remove mention markers before matching commands, keywords, or AI prompts.
      const text = String(message.content ?? raw.content ?? '')
        .replace(/<@!?[^>]+>\s*/g, '')
        .trim();

      if (!target) {
        logger.warn({ kind, rawEventType, hasMessageId: Boolean(messageId) }, 'Cannot reply to inbound QQ message');
        return;
      }

      // Record every received group sender, including image-only/empty-text messages.
      const memberRecord = kind === 'group' && !senderIsBot
        ? rememberGroupMember(groupOpenid, userId, displayName, avatarUrl)
        : null;

      logger.info({
        kind,
        rawEventType,
        hasReplyTarget: Boolean(message.replyTarget),
        hasFallbackTarget: Boolean(target),
        hasMessageId: Boolean(messageId),
        hasText: Boolean(text),
        hasSenderId: Boolean(userId),
        hasAvatar: Boolean(avatarUrl),
        groupMemberCount: memberRecord?.memberCount,
        newGroupMember: memberRecord?.added
      }, 'Inbound QQ message');

      // A group @ with no text is still a valid request; acknowledge it.
      if (!text) {
        if (kind === 'group' && isBotMentioned) {
          return reply(target, '我在呢！有什么事尽管说～');
        }
        return;
      }

      const now = Date.now();

      if (kind === 'group' && groupOpenid && userId && !senderIsBot && isGroupModerationEnabled(groupOpenid)) {
        const spamReason = checkGroupSpam(groupOpenid, userId, text, now);
        if (spamReason) {
          const noticeKey = scoreKey(groupOpenid, userId);
          const lastNotice = moderationNoticeCooldowns.get(noticeKey) || 0;
          if (now - lastNotice >= 60000) {
            moderationNoticeCooldowns.set(noticeKey, now);
            return reply(target, `🛡️ 温馨提醒：检测到你${spamReason}，请稍微放慢一点，避免影响群友聊天。若是误判请忽略。`);
          }
          return;
        }
      }

      const key = `${kind}:${target.targetId}:${userId}`;
      const previous = cooldowns.get(key) || 0;
      if (now - previous < Number(process.env.USER_COOLDOWN_MS || 1500)) return;
      cooldowns.set(key, now);

      if (isCreatorQuestion(text)) {
        return reply(target, getCreatorReply(`${kind}:${target.targetId}:${userId}`));
      }

      if (kind === 'group' && /^\/?(?:每日老婆|今日老婆)$/.test(text)) {
        if (!groupOpenid) return reply(target, '无法识别当前群，请稍后重试。');

        const members = seenGroupMembers.get(groupOpenid);
        if (!members || members.size === 0) {
          return reply(target, '本群还没有记录到群友消息。请先让群友在群里发言，再来 @我发送「每日老婆」哦。');
        }

        // Draw afresh for every command; do not cache by user or date.
        const candidates = [...members.values()];
        const chosen = candidates[randomInt(candidates.length)];
        const caption = `💗 今天你的老婆是：${chosen.displayName}！\n（从机器人在本群见过的 ${members.size} 位群友中随机抽选）`;
        if (chosen.avatarUrl) {
          try {
            return await client.sendImage(target, { url: chosen.avatarUrl }, { content: caption });
          } catch (err) {
            logger.warn({ err }, 'Could not send selected group member avatar; falling back to text');
          }
        }
        return reply(target, caption);
      }

      if (kind === 'group' && groupOpenid) {
        const guessInput = text.match(/^\/?猜\s*(\d{1,3})$/);
        if (guessInput) {
          const game = groupGames.get(groupOpenid);
          if (!game) return reply(target, '现在没有进行中的猜数字游戏。发送「/猜数字」就能开始！');
          if (Date.now() - game.startedAt > 10 * 60 * 1000) {
            groupGames.delete(groupOpenid);
            return reply(target, '⏰ 这局猜数字已经超时啦，发送「/猜数字」可以重新开始。');
          }
          const guess = Number(guessInput[1]);
          game.attempts += 1;
          if (guess === game.answer) {
            groupGames.delete(groupOpenid);
            const points = Math.max(3, 13 - game.attempts);
            const total = addGroupPoints(groupOpenid, userId, points);
            return reply(target, `🎉 恭喜猜中了！答案就是 ${game.answer}！\n你用了 ${game.attempts} 次尝试，获得 ${points} 积分，当前积分 ${total}。\n发送「/排行榜」查看群内排名。`);
          }
          return reply(target, `${guess < game.answer ? '⬆️ 太小了，再猜大一点！' : '⬇️ 太大了，再猜小一点！'}（已猜 ${game.attempts} 次）`);
        }
      }

      const command = text.match(/^\/?(help|ping|coin|roll|8ball|小游戏|猜数字|真心话|大冒险|抽签|签到|积分|排行榜|群规|群管状态|群管开关|ai|welcome|舰船|装备|配队|配装|碧蓝|表情包|随机表情包)(?:\s+([\s\S]*))?$/i);
      if (command) {
        const [, name, arg = ''] = command;
        try {
          switch (name.toLowerCase()) {
            case 'help': return reply(target, helpText());
            case '小游戏':
              return reply(target, '🎮 群聊小游戏\n/猜数字 - 开始 1–100 猜数字；发送「猜 50」提交答案\n/真心话 - 随机抽一条真心话\n/大冒险 - 随机抽一个小挑战\n/抽签 选项A、选项B、选项C - 随机帮你选\n/签到 - 每天领取 5 积分\n/积分 - 查看自己的积分\n/排行榜 - 查看本群积分前十\n\n提示：积分和游戏进度目前保存在机器人运行内存中，重启或重新部署后会重置。');
            case '群规':
              return reply(target, '📌 群聊交流提示\\n1. 友善交流，尊重其他群友。\\n2. 请勿刷屏、重复发送广告或恶意骚扰。\\n3. 不发布诈骗、钓鱼链接或违法违规内容。\\n4. 发生争执时先冷静沟通，必要时联系群管理员。\\n\\n机器人目前只进行温和防刷屏提醒，不会自动禁言、踢人或删除消息。');
            case '群管状态': {
              if (kind !== 'group' || !groupOpenid) return reply(target, '群管功能请在群聊中使用。');
              return reply(target, `🛡️ 本群温和防刷屏：${isGroupModerationEnabled(groupOpenid) ? '已开启' : '已关闭'}\\n检测范围：短时间重复刷同一句、短时间连续发送过多消息。\\n处理方式：提醒当事人，不自动禁言、踢人或删除消息。`);
            }
            case '群管开关': {
              if (kind !== 'group' || !groupOpenid) return reply(target, '群管设置请在群聊中使用。');
              if (!isAdmin(userId)) return reply(target, '只有配置了 ADMIN_OPENID 的机器人管理员可以切换群管功能。');
              const setting = arg.trim().toLowerCase();
              if (['开启', '开', 'on', '启用'].includes(setting)) groupModerationSettings.set(groupOpenid, true);
              else if (['关闭', '关', 'off', '停用'].includes(setting)) groupModerationSettings.set(groupOpenid, false);
              else return reply(target, '请使用：/群管开关 开启 或 /群管开关 关闭');
              return reply(target, `🛡️ 本群温和防刷屏已${isGroupModerationEnabled(groupOpenid) ? '开启' : '关闭'}。`);
            }
            case '猜数字': {
              if (kind !== 'group' || !groupOpenid) return reply(target, '猜数字游戏请在群聊中使用哦。');
              const activeGame = groupGames.get(groupOpenid);
              if (activeGame && Date.now() - activeGame.startedAt <= 10 * 60 * 1000) {
                return reply(target, '本群已经有一局猜数字正在进行啦！发送「猜 50」参与，或等这一局结束。');
              }
              if (activeGame) groupGames.delete(groupOpenid);
              const answer = randomInt(1, 101);
              groupGames.set(groupOpenid, { answer, attempts: 0, startedAt: Date.now(), starterId: userId });
              return reply(target, '🎯 猜数字游戏开始！我想了一个 1 到 100 之间的整数。群友都可以参与，发送「猜 50」来猜！先猜中的人获得积分。10 分钟内有效。');
            }
            case '真心话': {
              const prompts = ['最近一次心动是什么时候？', '你最想实现的一个愿望是什么？', '群里谁最有趣？为什么？', '最近做过最勇敢的事是什么？', '有没有一件一直想说却没说的事？', '你最难忘的一次旅行是什么？', '如果能获得一项超能力，你选什么？', '最近最开心的一件事是什么？'];
              return reply(target, `💬 真心话：${prompts[randomInt(prompts.length)]}`);
            }
            case '大冒险': {
              const prompts = ['用三个表情描述你现在的心情。', '夸夸群里最近发言的一位群友。', '把你的昵称改成一个可爱的名字，保持 10 分钟。', '发送一张你最近喜欢的图片。', '用一句话介绍自己，不能超过 15 个字。', '给群里分享一首最近常听的歌。', '用诗意的方式说一句“我饿了”。', '发一个你最常用的表情包。'];
              return reply(target, `🎲 大冒险：${prompts[randomInt(prompts.length)]}`);
            }
            case '抽签': {
              const options = arg.split(/[，,、|]/).map(value => value.trim()).filter(Boolean).slice(0, 20);
              if (options.length < 2) return reply(target, '请至少提供两个选项，例如：/抽签 奶茶、咖啡、果汁');
              return reply(target, `🎲 抽签结果：${options[randomInt(options.length)]}`);
            }
            case '签到': {
              if (kind !== 'group' || !groupOpenid || !userId) return reply(target, '签到请在群聊中使用哦。');
              const checkinKey = `${scoreKey(groupOpenid, userId)}:${taipeiDateKey()}`;
              if (dailyCheckins.has(checkinKey)) return reply(target, `你今天已经签到过啦！当前积分：${getGroupPoints(groupOpenid, userId)}。`);
              dailyCheckins.set(checkinKey, true);
              const total = addGroupPoints(groupOpenid, userId, 5);
              return reply(target, `✅ 签到成功！获得 5 积分。\n当前积分：${total}。明天再来签到吧！`);
            }
            case '积分': {
              if (kind !== 'group' || !groupOpenid || !userId) return reply(target, '积分请在群聊中查看哦。');
              return reply(target, `⭐ 你的群内积分：${getGroupPoints(groupOpenid, userId)}`);
            }
            case '排行榜': {
              if (kind !== 'group' || !groupOpenid) return reply(target, '排行榜请在群聊中查看哦。');
              const ranking = groupLeaderboard(groupOpenid);
              if (!ranking.length) return reply(target, '本群还没有积分记录。先发送「/签到」或参加猜数字游戏吧！');
              const lines = ranking.map((item, index) => { const name = seenGroupMembers.get(groupOpenid)?.get(item.userId)?.displayName; return `${index + 1}. ${item.userId === userId ? '你' : (name || '群友')}：${item.points} 分`; });
              return reply(target, `🏆 本群积分排行榜\n${lines.join('\n')}\n\n注：当前排行榜显示匿名群友标识，后续可完善昵称关联。`);
            }

            case '碧蓝': return reply(target, azurHelpText());
            case '表情包':
            case '随机表情包': {
              const sticker = name.toLowerCase() === '随机表情包' || !arg.trim()
                ? await randomSticker()
                : await findSticker(arg.trim());
              if (!sticker) {
                return reply(target, '表情包库里还没有匹配的图片哦。把你喜欢的表情包图片发给机器人管理员导入后，就能使用啦！');
              }
              await client.sendImage(target, { localPath: sticker.path });
              return;
            }
            case '舰船': {
              if (!arg.trim()) return reply(target, '请这样使用：/舰船 企业');
              return reply(target, await describeShip(arg.trim()));
            }
            case '装备': {
              if (!arg.trim()) return reply(target, '请这样使用：/装备 双联装406mm主炮');
              return reply(target, await describeEquipment(arg.trim()));
            }
            case '配队': {
              if (!arg.trim()) return reply(target, '请这样使用：/配队 用途 | 舰船1、舰船2、舰船3...\n例如：/配队 14图道中 | 独角兽、海伦娜、能代、企业、君主、长门');
              const [goalPart, shipsPart = ''] = arg.split('|', 2);
              const shipNames = shipsPart.split(/[，,、\s]+/).map(value => value.trim()).filter(Boolean);
              if (shipNames.length < 3) {
                return reply(target, '为了给你真正能用的配队，请在竖线后面写出至少 3 艘你拥有的舰船。\n示例：/配队 Boss战 | 企业、海伦娜、欧根亲王、约克公爵、独角兽、柴郡');
              }
              const fleet = await buildFleetContext(shipNames);
              if (!fleet.found.length) return reply(target, '没有识别到你提供的舰船名称，请检查名称后重试。');
              const gameContext = [
                '你现在是《碧蓝航线》配队顾问。以下是从 AzurAPI 社区数据库读取的舰船资料，资料可能有延迟。',
                '只把下方已查到的舰船视为用户拥有；不要擅自添加未列出的舰船。',
                '请先分析舰种、阵营、技能描述和装备槽位，再按用户给出的用途给出前排/后排建议。',
                '如果缺少关卡机制、练度、装备库存或关键船，请明确指出并询问，不要编造技能效果、强度排名或必定通关的结论。',
                '区分数据库事实与战术推断。装备推荐若缺少装备库存或可靠环境资料，应给出方向和替代原则，不要假装已核验具体装备。',
                `玩家目标：${goalPart.trim() || '通用配队'}`,
                `舰船资料：${JSON.stringify(fleet.found)}`,
                fleet.missing.length ? `未能在数据库识别的名称：${fleet.missing.join('、')}` : ''
              ].filter(Boolean).join('\n');
              const prompt = `请为我分析碧蓝航线配队。目标：${goalPart.trim() || '通用'}。我列出的舰船：${shipNames.join('、')}。请给出前排、后排安排、每艘船的职责、队伍优缺点，以及下一步最需要补充的信息。`;
              return reply(target, await askAI(prompt, [], gameContext));
            }
            case '配装': {
              if (!arg.trim()) return reply(target, '请这样使用：/配装 企业 | Boss战');
              const [shipQuery, goal = '通用环境'] = arg.split('|', 2);
              const context = await buildEquipmentContext(shipQuery.trim());
              if (!context.ship) return reply(target, `没有在资料库中找到舰船“${shipQuery.trim()}”。请检查舰船名称。`);
              const gearSystem = [
                '你现在是《碧蓝航线》装备顾问。下面是 AzurAPI 社区数据中的舰船槽位和同类装备候选资料。',
                '只能从候选装备中提出具体装备名；如果某槽位没有候选装备，就说明资料不足，不要凭空造装备名。',
                '装备数据不是强度榜。必须根据装备属性、舰船技能和用户的战斗目标解释选择；若缺少护甲类型、轴、关卡或装备强化等级，说明结论可能变化。',
                '明确区分数据事实和你的战术推断。不要声称候选列表已经按强度排名。',
                `舰船与装备候选：${JSON.stringify(context)}`
              ].join('\n');
              const prompt = `请为《碧蓝航线》的${context.ship.name}推荐装备。用途：${goal.trim() || '通用环境'}。请按装备槽位逐一推荐主选、可替代选项和理由，并说明哪些判断还需要关卡或库存信息才能确定。`;
              return reply(target, await askAI(prompt, [], gearSystem));
            }
            case 'ping': return reply(target, 'pong 🏓 机器人运行正常。');
            case 'coin': return reply(target, randomInt(2) ? '🪙 正面！' : '🪙 反面！');
            case 'roll': {
              const max = Math.min(1000000, Math.max(2, Number.parseInt(arg, 10) || 100));
              return reply(target, `🎲 你掷出了：${randomInt(1, max + 1)}（1–${max}）`);
            }
            case '8ball': {
              if (!arg) return reply(target, '请这样问：/8ball 我今天会有好运吗？');
              const answers = ['当然会！', '很有可能。', '值得期待。', '现在还不好说。', '再试一次吧。', '今天先保持乐观！'];
              return reply(target, `🎱 ${answers[randomInt(answers.length)]}`);
            }
            case 'ai': {
              if (!arg.trim()) return reply(target, '请在 /ai 后面输入问题。');
              return reply(target, await askAI(arg));
            }
            case 'welcome':
              if (!isAdmin(userId)) return reply(target, '只有机器人管理员可以使用此指令。');
              return reply(target, arg || '欢迎新朋友加入本群！🎉');
            default: return;
          }
        } catch (err) {
          logger.error({ err, command: name }, 'Command failed');
          return reply(target, '执行失败了，请稍后再试。游戏资料可能暂时无法加载，请过一会儿重试。');
        }
      }

      const conversationId = `${kind}:${target.targetId}:${userId}`;
      const history = conversations.get(conversationId) || [];

      if (kind === 'group') {
        const stickerCategory = [
          { words: ['笑死', '哈哈', '绷不住', '笑哭'], category: '笑' },
          { words: ['哭了', '呜呜', '难过', '伤心'], category: '哭' },
          { words: ['生气', '气死', '愤怒'], category: '生气' },
          { words: ['可爱', '贴贴', '喜欢'], category: '可爱' },
          { words: ['无语', '沉默', '离谱'], category: '无语' }
        ].find(item => item.words.some(word => text.includes(word)));
        if (stickerCategory) {
          const groupKey = String(groupOpenid || target.targetId);
          const lastStickerAt = stickerCooldowns.get(groupKey) || 0;
          if (now - lastStickerAt >= 60000) {
            const sticker = await findSticker(stickerCategory.category);
            if (sticker) {
              stickerCooldowns.set(groupKey, now);
              await client.sendImage(target, { localPath: sticker.path });
              return;
            }
          }
        }
        const match = keywords.find(item => item.words.some(word => text.includes(word)));
        if (match) return reply(target, match.reply);
        // Explicit @bot messages always get a response; cooldowns only limit
        // unsolicited group participation.
        if (!isBotMentioned) {
          if (!shouldAutoReplyInGroup(text)) return;

          const groupKey = String(groupOpenid || target.targetId);
          const groupCooldownMs = Math.max(10000, Number(process.env.GROUP_AUTO_REPLY_COOLDOWN_MS || 30000));
          const userCooldownMs = Math.max(groupCooldownMs, Number(process.env.GROUP_USER_AUTO_REPLY_COOLDOWN_MS || 90000));
          const lastGroupReply = groupAutoReplyCooldowns.get(groupKey) || 0;
          const lastUserReply = userAutoReplyCooldowns.get(key) || 0;
          if (now - lastGroupReply < groupCooldownMs || now - lastUserReply < userCooldownMs) return;
          groupAutoReplyCooldowns.set(groupKey, now);
          userAutoReplyCooldowns.set(key, now);

          while (groupAutoReplyCooldowns.size > 1000) {
            groupAutoReplyCooldowns.delete(groupAutoReplyCooldowns.keys().next().value);
          }
          while (userAutoReplyCooldowns.size > 5000) {
            userAutoReplyCooldowns.delete(userAutoReplyCooldowns.keys().next().value);
          }
        }
      }

      try {
        const groupSystem = kind === 'group'
          ? '你是这个 QQ 群里有稳定个性的 AI 群友「小助手」：热情、机灵、友善，略带幽默，像熟悉群聊气氛的朋友；不刻薄、不刷屏、不强行插话。只针对当前消息作简洁自然的回应，通常 1 到 3 句话；可以适度接梗，但不要人身攻击、羞辱或煽动群友冲突。尊重群主和群规。不要声称拥有真实情感、现实身份或未提供的群成员隐私。涉及碧蓝航线时优先依据已知资料；不确定的版本、活动和数值要明确说明，不要编造。'
          : '';
        const answer = await askAI(text, history, groupSystem);
        const nextHistory = [
          ...history,
          { role: 'user', content: text.slice(0, 4000) },
          { role: 'assistant', content: answer.slice(0, 4000) }
        ].slice(-MAX_HISTORY_MESSAGES);
        if (!conversations.has(conversationId) && conversations.size >= MAX_CONVERSATIONS) {
          conversations.delete(conversations.keys().next().value);
        }
        conversations.set(conversationId, nextHistory);
        return reply(target, answer);
      } catch (err) {
        logger.error({ err, kind }, 'AI reply failed');
        return reply(target, '我收到你的消息了，但 AI 服务暂时繁忙或连接超时。请稍后再 @ 我试一次。');
      }
    }
  };
}
