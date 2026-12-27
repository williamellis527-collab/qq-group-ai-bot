import { randomInt } from 'node:crypto';

const keywords = [
  { words: ['你好', '在吗', '嗨'], reply: '你好呀！有什么我可以帮你？' },
  { words: ['你是谁', '介绍一下'], reply: '我是 QQ 官方机器人 AI 助手，支持智能问答、关键词回复和娱乐指令。发送 /help 查看功能。' },
  { words: ['谢谢', '感谢'], reply: '不客气！很高兴能帮到你 😊' },
  { words: ['晚安'], reply: '晚安，祝你今晚有个好梦 🌙' }
];
const cooldowns = new Map();
const conversations = new Map();
const MAX_HISTORY_MESSAGES = 12;
const MAX_CONVERSATIONS = 500;

function isAdmin(userId) {
  return (process.env.ADMIN_OPENID || '').split(',').map(x => x.trim()).filter(Boolean).includes(String(userId));
}
function helpText() {
  return [
    '🤖 QQ 官方机器人功能',
    '/help 或 help - 查看帮助',
    '/ai 你的问题 - AI 智能问答',
    '/roll [最大值] - 掷骰子',
    '/coin - 抛硬币',
    '/8ball 问题 - 趣味回答',
    '/ping 或 ping - 检查机器人状态',
    '在群里 @机器人也可以提问。'
  ].join('\n');
}
async function askAI(prompt, history = []) {
  const key = process.env.AI_API_KEY;
  if (!key) return 'AI 功能尚未配置。管理员需要在部署环境中设置 AI_API_KEY。';
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  const url = `${base}/chat/completions`;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: process.env.AI_SYSTEM_PROMPT || '你是一个像 ChatGPT 一样自然、友善、有耐心的中文 AI 助手。认真理解用户真正想表达的意思，结合上下文回答，不要只匹配关键词；不确定时先澄清，不编造事实。' },
            ...history.slice(-MAX_HISTORY_MESSAGES),
            { role: 'user', content: prompt.slice(0, 4000) }
          ],
          max_tokens: 700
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
    // QQ group passive replies have a short validity window; reply to the
    // triggering message immediately instead of attempting unsolicited pushes.
    return client.sendText(target, String(text).slice(0, 2000));
  }

  return {
    async handleMessage(message) {
      const kind = message?.kind;
      if (!['group', 'c2c'].includes(kind)) return;
      const target = message.replyTarget;
      const userId = message.senderId;
      const text = String(message.content || '').trim();
      if (!target || !text) return;

      const now = Date.now();
      const key = `${kind}:${target.targetId}:${userId}`;
      const previous = cooldowns.get(key) || 0;
      if (now - previous < Number(process.env.USER_COOLDOWN_MS || 1500)) return;
      cooldowns.set(key, now);

      const command = text.match(/^\/?(help|ping|coin|roll|8ball|ai|welcome)(?:\s+([\s\S]*))?$/i);
      if (command) {
        const [, name, arg = ''] = command;
        try {
          switch (name.toLowerCase()) {
            case 'help': return reply(target, helpText());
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
          return reply(target, '执行失败了，请稍后再试。');
        }
      }

      const conversationId = `${kind}:${target.targetId}:${userId}`;
      const history = conversations.get(conversationId) || [];

      if (kind === 'group' && process.env.GROUP_AI_REPLY !== 'true') {
        const match = keywords.find(item => item.words.some(word => text.includes(word)));
        if (match) return reply(target, match.reply);
        return;
      }

      try {
        const answer = await askAI(text, history);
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
