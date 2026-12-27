import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { getClassSkills } from './rpg.js';

const PALETTES = {
  '剑士': ['#F06A72', '#FFB36A', '#7D263F'],
  '魔法师': ['#8B6BFF', '#61C7FF', '#34266E'],
  '弓箭手': ['#36B78B', '#A8E56B', '#174D45'],
  '牧师': ['#E6B95B', '#FFF0A8', '#72521D'],
  '刺客': ['#A56BCE', '#F078B6', '#45245F'],
  '圣骑士': ['#55A9E8', '#D8F2FF', '#1F4774']
};
const SYMBOLS = { '剑士': 'SWORD', '魔法师': 'ARCANE', '弓箭手': 'RANGER', '牧师': 'SAINT', '刺客': 'SHADOW', '圣骑士': 'GUARD' };
const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const requiredXp = level => 100 + (level - 1) * 50;

async function avatarData(url) {
  if (!url || !/^https?:\/\//i.test(url)) return '';
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return '';
    const type = response.headers.get('content-type') || '';
    if (!type.startsWith('image/')) return '';
    const data = Buffer.from(await response.arrayBuffer());
    if (!data.length || data.length > 3 * 1024 * 1024) return '';
    const png = await sharp(data, { limitInputPixels: 16_000_000 })
      .resize(240, 240, { fit: 'cover', position: 'attention' }).png().toBuffer();
    return png.toString('base64');
  } catch {
    return '';
  }
}

export async function renderRpgCard(player, avatarUrl) {
  const [accent, glow, deep] = PALETTES[player.className] || PALETTES['剑士'];
  const xpMax = requiredXp(player.level);
  const progress = player.level >= 50 ? 100 : Math.max(0, Math.min(100, player.xp / xpMax * 100));
  const avatar = await avatarData(avatarUrl);
  const name = escapeXml(String(player.displayName || '无名冒险者').slice(0, 18));
  const className = escapeXml(player.className);
  const title = escapeXml(player.title || '初出茅庐');
  const gold = Number(player.gold) || 0;
  const level = Number(player.level) || 1;
  const skills = getClassSkills(player.className, level);
  const skillRows = skills.map((skill, index) => {
    const y = 1320 + index * 66;
    const stateColor = skill.unlocked ? accent : '#69738B';
    const stateText = skill.unlocked ? `已解锁 · ${skill.type}` : `Lv.${skill.unlock} 解锁 · 未解锁`;
    return `<circle cx="145" cy="${y-8}" r="20" fill="${stateColor}" opacity=".22" stroke="${stateColor}" stroke-width="2"/><text x="145" y="${y}" text-anchor="middle" class="body" font-size="18">${index+1}</text><text x="190" y="${y-4}" class="body" font-size="25">${escapeXml(skill.name)}</text><text x="930" y="${y-4}" text-anchor="end" fill="${stateColor}" font-size="19">${escapeXml(stateText)}</text><text x="190" y="${y+25}" class="muted" font-size="18">${escapeXml(skill.desc)}</text>`;
  }).join('');
  const stats = [
    ['STR', '力量', player.stats?.力量 || 0, '#FF8A82'],
    ['INT', '智力', player.stats?.智力 || 0, '#8D9DFF'],
    ['VIT', '体质', player.stats?.体质 || 0, '#70D6A7'],
    ['AGI', '敏捷', player.stats?.敏捷 || 0, '#69C9E8'],
    ['LUK', '幸运', player.stats?.幸运 || 0, '#F2C86E']
  ];
  const statRows = stats.map(([short, label, value, color], index) => {
    const y = 872 + index * 70;
    const width = Math.max(8, Math.min(420, Number(value) * 16));
    return `<text x="104" y="${y}" class="muted" font-size="22">${short}</text>
      <text x="190" y="${y}" class="body" font-size="25">${label}</text>
      <rect x="330" y="${y-23}" width="430" height="14" rx="7" fill="#28334E"/>
      <rect x="330" y="${y-23}" width="${width}" height="14" rx="7" fill="${color}"/>
      <text x="800" y="${y}" class="body" font-size="24" text-anchor="end">${value}</text>`;
  }).join('');
  const avatarMarkup = avatar
    ? `<image href="data:image/png;base64,${avatar}" x="100" y="250" width="220" height="220" clip-path="url(#avatarClip)"/>`
    : `<circle cx="210" cy="360" r="110" fill="#263452"/><text x="210" y="380" text-anchor="middle" font-size="92" font-weight="800" fill="${glow}">${escapeXml((player.className || 'R').slice(0,1))}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1650" viewBox="0 0 1080 1650">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#11182B"/><stop offset=".55" stop-color="#1B2340"/><stop offset="1" stop-color="#101729"/></linearGradient>
    <linearGradient id="hero" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset="1" stop-color="${accent}"/></linearGradient>
    <linearGradient id="xp" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${glow}"/></linearGradient>
    <clipPath id="avatarClip"><circle cx="210" cy="360" r="110"/></clipPath>
    <style>.body{font-family:'Noto Sans CJK TC','Noto Sans CJK SC',sans-serif;fill:#F5F7FF}.muted{font-family:'Noto Sans CJK TC','Noto Sans CJK SC',sans-serif;fill:#9EABC7}.small{font-family:'Noto Sans CJK TC','Noto Sans CJK SC',sans-serif;fill:#D7DFF3}</style>
  </defs>
  <rect width="1080" height="1350" fill="url(#bg)"/>
  <circle cx="920" cy="190" r="260" fill="${accent}" opacity=".12"/><circle cx="80" cy="1040" r="230" fill="${glow}" opacity=".07"/>
  <rect x="46" y="42" width="988" height="1266" rx="42" fill="none" stroke="${accent}" stroke-opacity=".65" stroke-width="3"/>
  <text x="88" y="112" class="small" font-size="25" letter-spacing="5">ADVENTURER GUILD  /  CHARACTER FILE</text>
  <text x="88" y="172" class="body" font-size="42" font-weight="800">冒险者身份档案</text>
  <rect x="82" y="218" width="916" height="390" rx="34" fill="url(#hero)" opacity=".95"/>
  <circle cx="210" cy="360" r="124" fill="none" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="7"/>
  ${avatarMarkup}
  <text x="380" y="318" class="small" font-size="24" letter-spacing="4">${escapeXml(SYMBOLS[player.className] || 'ADVENTURER')}</text>
  <text x="380" y="388" class="body" font-size="54" font-weight="800">${name}</text>
  <text x="380" y="444" class="body" font-size="31">${className}  ·  Lv.${level}</text>
  <rect x="380" y="476" width="500" height="58" rx="29" fill="#11182B" fill-opacity=".38"/>
  <text x="630" y="514" text-anchor="middle" class="body" font-size="25">${title}</text>
  <rect x="82" y="642" width="916" height="156" rx="28" fill="#202B47" stroke="#354363" stroke-width="2"/>
  <text x="120" y="700" class="muted" font-size="23">冒险经验  /  EXP</text>
  <text x="955" y="700" class="body" font-size="25" text-anchor="end">${player.xp} / ${xpMax}</text>
  <rect x="120" y="728" width="835" height="24" rx="12" fill="#11182B"/>
  <rect x="120" y="728" width="${835 * progress / 100}" height="24" rx="12" fill="url(#xp)"/>
  <text x="120" y="775" class="muted" font-size="19">${progress.toFixed(1)}% TO NEXT LEVEL</text>
  <rect x="82" y="824" width="916" height="402" rx="28" fill="#202B47" stroke="#354363" stroke-width="2"/>
  <text x="120" y="878" class="body" font-size="30" font-weight="700">角色属性  /  STATUS</text>
  ${statRows}
  <rect x="82" y="1250" width="916" height="330" rx="28" fill="#202B47" stroke="#354363" stroke-width="2"/>
  <text x="120" y="1305" class="body" font-size="30" font-weight="700">职业技能  /  CLASS SKILLS</text>
  ${skillRows}
  <path d="M120 1600 H955" stroke="#394866" stroke-width="2"/>
  <text x="120" y="1630" class="small" font-size="24">GOLD  ${gold} G</text>
  <text x="955" y="1630" class="muted" font-size="19" text-anchor="end">QQ GROUP RPG  ·  YOUR ADVENTURE BEGINS</text>
  </svg>`;
  const hash = createHash('sha256').update(JSON.stringify(player)).update(avatar).digest('hex').slice(0, 16);
  const outputPath = path.join(os.tmpdir(), `qq-rpg-card-${hash}.png`);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(outputPath);
  return outputPath;
}
