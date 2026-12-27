import { randomInt } from 'node:crypto';
import { sendGroupMessage, sendPrivateMessage } from './adapters/onebot.js';

const keywords = [
  { words: ['你好', '在吗', '嗨'], reply: '你好呀！有什么我可以帮你？' },
  { words: ['你是谁', '介绍一下'], reply: '我是群聊 AI 助手，支持智能问答、关键词回复和娱乐指令。发送 /help 查看功能。' },
  { words: ['谢谢', '感谢'], reply: '不客气！很高兴能帮到你 😊' },
  { words: ['晚安'], reply: '晚安，祝你今晚有个好梦 🌙' }
];
const cooldowns = new Map();
const lastMessage = new Map();

function textOf(message) {
  if (typeof message === 'string') return message;
  if (!Array.isArray(message)) return '';
  return message.filter(x => x.type === 'text').map(x => x.data?.text || '').join('').trim();
}
function isAdmin(userId) {
  return (process.env.ADMIN_QQ || '').split(',').map(x => x.trim()).filter(Boolean).includes(String(userId));
}
function helpText() {
  return [
    '🤖 群聊机器人功能',
    '/help - 查看帮助',
    '/ai 你的问题 - AI 智能问答',
    '/roll [最大值] - 掷骰子',
    '/coin - 抛硬币',
    '/8ball 问题 - 随机趣味回答',
    '/ping - 检查机器人状态',
    '也可以直接发送关键词与我互动。'
  ].join('\n');
}
async function askAI(prompt) {
  const key = process.env.AI_API_KEY;
  if (!key) return 'AI 功能尚未配置。管理员需要设置 AI_API_KEY、AI_BASE_URL 和 AI_MODEL。';
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: process.env.AI_SYSTEM_PROMPT || '你是一个友善、简洁、守规矩的 QQ 群聊助手。优先使用中文回答。' },
        { role: 'user', content: prompt.slice(0, 4000) }
      ],
      temperature: 0.7,
      max_tokens: 700
    }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`AI provider returned HTTP ${response.status}`);
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || '这次没有生成有效回答，请稍后再试。';
}

export function createBot({ logger }) {
  async function reply(groupId, userId, text) {
    if (groupId) return sendGroupMessage(groupId, text);
    return sendPrivateMessage(userId, text);
  }

  return {
    async handleEvent(event) {
      if (!event || event.post_type !== 'message') {
        if (event?.post_type === 'notice' && event.notice_type === 'group_increase') {
          const welcome = process.env.WELCOME_MESSAGE || '欢迎新朋友加入本群！🎉 发送 /help 可以查看机器人功能。';
          await sendGroupMessage(event.group_id, welcome);
        }
        return null;
      }
      if (event.message_type !== 'group' && event.message_type !== 'private') return null;
      if (event.sub_type === 'anonymous') return null;

      const groupId = event.message_type === 'group' ? event.group_id : null;
      const userId = event.user_id;
      const text = textOf(event.message);
      if (!text) return null;

      const scope = String(groupId || userId);
      const now = Date.now();
      const previous = cooldowns.get(`${scope}:${userId}`) || 0;
      if (now - previous < Number(process.env.USER_COOLDOWN_MS || 2500)) return null;
      cooldowns.set(`${scope}:${userId}`, now);

      const command = text.match(/^\/(\w+)(?:\s+([\s\S]*))?$/);
      if (command) {
        const [, name, arg = ''] = command;
        try {
          switch (name.toLowerCase()) {
            case 'help': return reply(groupId, userId, helpText());
            case 'ping': return reply(groupId, userId, 'pong 🏓 机器人运行正常。');
            case 'coin': return reply(groupId, userId, randomInt(2) ? '🪙 正面！' : '🪙 反面！');
            case 'roll': {
              const max = Math.min(1000000, Math.max(2, Number.parseInt(arg, 10) || 100));
              return reply(groupId, userId, `🎲 你掷出了：${randomInt(1, max + 1)}（1–${max}）`);
            }
            case '8ball': {
              if (!arg) return reply(groupId, userId, '请这样问：/8ball 我今天会有好运吗？');
              const answers = ['当然会！', '很有可能。', '值得期待。', '现在还不好说。', '再试一次吧。', '今天先保持乐观！'];
              return reply(groupId, userId, `🎱 ${answers[randomInt(answers.length)]}`);
            }
            case 'ai': {
              if (!arg.trim()) return reply(groupId, userId, '请在 /ai 后面输入问题。');
              const answer = await askAI(arg);
              return reply(groupId, userId, answer);
            }
            case 'welcome':
              if (!isAdmin(userId)) return reply(groupId, userId, '只有机器人管理员可以使用此指令。');
              return reply(groupId, userId, arg || '欢迎新朋友加入本群！🎉');
            default: return null;
          }
        } catch (error) {
          logger.error({ err: error, command: name }, 'Command failed');
          return reply(groupId, userId, '执行失败了，请稍后再试。');
        }
      }

      if (groupId) {
        const last = lastMessage.get(String(groupId)) || 0;
        const interval = Number(process.env.GROUP_AI_INTERVAL_MS || 15000);
        const mentioned = Array.isArray(event.message) && event.message.some(x => x.type === 'at' && String(x.data?.qq) === String(event.self_id));
        if (mentioned || (process.env.AI_REPLY_ALL === 'true' && now - last >= interval)) {
          lastMessage.set(String(groupId), now);
          try {
            return reply(groupId, userId, await askAI(text));
          } catch (error) {
            logger.error({ err: error }, 'AI reply failed');
            return reply(groupId, userId, 'AI 暂时开小差了，请稍后再试。');
          }
        }
        const match = keywords.find(item => item.words.some(word => text.includes(word)));
        if (match) return reply(groupId, userId, match.reply);
      } else {
        try { return reply(null, userId, await askAI(text)); }
        catch (error) { logger.error({ err: error }, 'Private AI reply failed'); return reply(null, userId, 'AI 暂时不可用，请稍后再试。'); }
      }
      return null;
    }
  };
}
