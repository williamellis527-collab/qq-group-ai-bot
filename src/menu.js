import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

export const MENU_SECTIONS = [
  { title: '中国大陆网络梗文化', color: '#D96AA7', items: [
    ['/梗库', '查看已收录的谐音梗、经典网络梗和常见流行语分类。'],
    ['/梗解释 梗词', '解释梗的含义、使用语境和接梗方式；例如 /梗解释 栓Q。'],
    ['自然接梗', '聊天时识别已收录的网络梗，结合上下文自然回应，不强行解释或刷梗。']
  ]},
  { title: 'AI 聊天与日常工具', color: '#4F8CFF', items: [
    ['/ai 你的问题', 'AI 智能问答；也可以直接在群里和我聊天。'],
    ['普通聊天关键词', '你好、在吗、嗨；谢谢、感谢；晚安；你是谁、介绍一下。'],
    ['/roll [最大值]', '掷骰子，默认 1–100。'], ['/coin', '抛硬币，随机正面或反面。'],
    ['/8ball 问题', '趣味问答，抽取一条随机回答。'], ['每日运势 / 今日运势 / 运势', '每位群友每天有独立且固定的运势：等级、幸运数字、幸运颜色、今日宜忌。'], ['/ping', '检查机器人是否在线。'],
    ['/help 或 菜单', '查看文字帮助或生成这张功能菜单图片。']
  ]},
  { title: '群聊小游戏', color: '#A16BFF', items: [
    ['/小游戏', '查看小游戏玩法说明。'], ['/猜数字', '开启 1–100 猜数字；全群都能参与。'],
    ['猜 50', '提交猜测数字；先猜中者获得 3–12 积分。'], ['/真心话', '随机抽取一条真心话问题。'],
    ['/大冒险', '随机抽取一个轻松挑战。'], ['/抽签 A、B、C', '从至少两个、最多 20 个选项中随机选一个。']
  ]},
  { title: '群友 RPG 身份系统', color: '#8B65D6', items: [
    ['/RPG帮助', '查看 RPG 玩法和所有触发指令。'],
    ['/RPG职业', '查看剑士、魔法师、弓箭手、牧师、刺客、圣骑士六大职业。'],
    ['/创建角色 职业名', '创建本群独立的 RPG 冒险者角色。'],
    ['/我的角色', '生成精美角色卡，展示职业立绘、等级、五项属性与职业技能解锁情况。'],
    ['/RPG角色卡', '重新生成并发送你的角色卡图片。'],
    ['/RPG签到', '每日领取 RPG 经验和金币。'],
    ['/RPG排行榜', '查看本群冒险者等级排名。']
  ]},
  { title: 'AI 专属陪伴与个人档案', color: '#16A58A', items: [
    ['/称呼 新名字', '设置机器人对你的专属称呼；/称呼 清除 可恢复默认称呼。'],
    ['/我的档案', '查看互动熟悉度、专属称呼、已保存记忆数量和自动记忆状态。'],
    ['/记住 内容', '保存你希望我以后记住的个人信息或偏好。'],
    ['/我的记忆', '查看我为你保存的记忆。'], ['/忘记 序号|全部', '删除指定记忆或清除当前群/私聊范围内的全部记忆。'],
    ['/记忆开关 开启|关闭', '开启或关闭自动长期记忆；只保存明确表达的稳定偏好。'], ['/记忆状态', '查看自己的自动长期记忆是否开启。']
  ]},
  { title: '群聊管理', color: '#E28A36', items: [
    ['/群规', '查看本群自定义群规或默认交流提示。'],
    ['/群规设置 内容', '机器人管理员设置本群自定义群规；需配置 ADMIN_OPENID。'],
    ['/群规清除', '机器人管理员清除本群自定义群规；需配置 ADMIN_OPENID。'],
    ['/群统计', '查看机器人实际收到的今日消息量、累计消息量和今日活跃成员排行。'],
    ['/系统状态', '机器人管理员查看 QQ 连接、AI 请求、数据库持久化和异常计数。'],
    ['/群管状态', '查看本群温和防刷屏是否开启。'],
    ['/群管开关 开启|关闭', '管理员切换防刷屏提醒；需配置 ADMIN_OPENID。'],
    ['自动防刷屏', '检测重复内容或连续高频发言并温和提醒；不禁言、不踢人、不删消息。']
  ]},
  { title: '群聊娱乐与表情包', color: '#E45C83', items: [
    ['每日老婆 / 今日老婆', '直接在群里发送，不用 @；从机器人见过的本群群友中随机抽选。'],
    ['@群友 + 草', '对一位群友发送「草」，机器人生成双方真实头像的循环 GIF（被 @ 者在左，发送者在右）。'],
    ['/收藏表情包（附图片）', '手动把当前图片收藏到本群的独立表情包库。'], ['/表情包收藏夹', '查看本群已收藏的表情包、分类和编号。'], ['/删除表情包 编号', '删除本群收藏夹中指定编号的图片。'],
    ['/表情包 关键词', '优先从本群收藏库按分类或标签发送；没有匹配时再使用内置图片。'], ['/随机表情包', '从本群收藏库或内置库随机发送一张表情包图片。'],
    ['自动表情包记忆', '收到群图片后先去重，再由 AI 识别是否为表情包；每群每天最多自动收藏 20 张，普通照片和隐私图片会跳过。'],
    ['自动表情包触发词', '笑死、哈哈、绷不住；哭了、呜呜、难过；生气、气死；可爱、贴贴；无语、沉默、离谱。']
  ]},
  { title: '主动接话与机器人性格', color: '#2996B7', items: [
    ['主动参与群聊', '收到群消息后，遇到提问、聊天话题或少量普通闲聊时低频接话。'],
    ['创造者问题', '发送“谁创造了你”“你的主人是谁”等类似问题，机器人会回答群主是创造者。'],
    ['傲娇型 AI 人格', '女性身份、嘴硬心软；根据群友熟悉程度和聊天情绪自然调整开心、害羞、温柔或认真程度，不刻薄、不制造依赖。'],
    ['节日主动祝福', '节日当天台北时间上午 9:00 向机器人已记录的群聊主动发送一次傲娇风格祝福；受 QQ 主动消息权限和平台额度限制。'],
    ['群聊礼仪', '友善、机灵、傲娇但不刻薄；避免刷屏、人身攻击和挑起争执。']
  ]}
];

function xml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}
function wrapText(input, maxChars = 40) {
  const chars = Array.from(String(input));
  const lines = [];
  while (chars.length) lines.push(chars.splice(0, maxChars).join(''));
  return lines.length ? lines : [''];
}
function buildSvg() {
  const width = 1080, pad = 48, cardWidth = width - pad * 2;
  const sections = MENU_SECTIONS.map(section => ({
    ...section, items: section.items.map(([trigger, description]) => ({ trigger, lines: wrapText(description) }))
  }));
  const heights = sections.map(section => 84 + section.items.reduce((sum, item) => sum + 44 + item.lines.length * 29, 0) + 24);
  const height = 290 + heights.reduce((a, b) => a + b, 0) + 95;
  let y = 270;
  const cards = [];
  sections.forEach((section, index) => {
    const h = heights[index];
    cards.push(`<rect x="${pad}" y="${y}" width="${cardWidth}" height="${h}" rx="28" fill="#fff" stroke="#E8ECF4" stroke-width="2"/><rect x="${pad}" y="${y}" width="12" height="${h}" rx="6" fill="${section.color}"/>`);
    cards.push(`<text x="${pad+34}" y="${y+55}" font-size="32" font-weight="700" fill="#18243A">${xml(section.title)}</text>`);
    let iy = y + 100;
    section.items.forEach(item => {
      cards.push(`<text x="${pad+36}" y="${iy}" font-size="24" font-weight="700" fill="${section.color}">${xml(item.trigger)}</text>`);
      iy += 34;
      item.lines.forEach(line => { cards.push(`<text x="${pad+36}" y="${iy}" font-size="21" fill="#536078">${xml(line)}</text>`); iy += 29; });
      iy += 10;
    });
    y += h + 22;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EEF4FF"/><stop offset="1" stop-color="#F8F2FF"/></linearGradient><linearGradient id="hero" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#345FEA"/><stop offset="1" stop-color="#8A55D9"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#bg)"/><circle cx="980" cy="75" r="170" fill="#fff" opacity=".28"/>
    <rect x="${pad}" y="38" width="${cardWidth}" height="200" rx="34" fill="url(#hero)"/>
    <text x="86" y="112" font-size="26" fill="#DCE7FF" font-weight="600">QQ GROUP AI ASSISTANT</text>
    <text x="86" y="174" font-size="54" fill="#fff" font-weight="800">小助手 · 功能菜单</text>
    <text x="86" y="213" font-size="22" fill="#E8EFFF">发送对应指令即可使用 · 不需要记住所有玩法</text>
    ${cards.join('')}
    <text x="540" y="${height-58}" font-size="19" fill="#69758B" text-anchor="middle">提示：群消息接收范围受 QQ 开放平台权限限制 · 菜单随功能目录自动更新</text>
  </svg>`;
}
export async function renderMenuImage() {
  const svg = buildSvg();
  const hash = createHash('sha256').update(svg).digest('hex').slice(0, 16);
  const outputPath = path.join(os.tmpdir(), `qq-bot-menu-${hash}.png`);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(outputPath);
  return outputPath;
}
export function menuHelpText() {
  return MENU_SECTIONS.map(section => `【${section.title}】\n${section.items.map(([trigger, description]) => `${trigger}：${description}`).join('\n')}`).join('\n\n');
}
