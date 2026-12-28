const STOP_WORDS = new Set(['我是','我们','你们','他们','这个','那个','然后','因为','所以','但是','如果','可以','怎么','什么','一个','一下','就是','不是','现在','今天','明天','觉得','希望','以后','请你','帮我','告诉','还有','已经','真的','比较','非常','特别','喜欢','不喜欢']);
function normalize(value) { return String(value || '').toLocaleLowerCase().replace(/[\\s，。！？!?、,.；;：:「」『』（）()【】]/g, ''); }
function terms(value) {
  const chunks = normalize(value).match(/[a-z0-9_]+|[\\u4e00-\\u9fff]{2,}/g) || [];
  const result = new Set();
  for (const chunk of chunks) {
    if (/^[a-z0-9_]+$/.test(chunk)) { if (chunk.length > 1) result.add(chunk); continue; }
    for (let i = 0; i < chunk.length - 1; i++) { const gram = chunk.slice(i, i + 2); if (!STOP_WORDS.has(gram)) result.add(gram); }
    if (chunk.length <= 6 && !STOP_WORDS.has(chunk)) result.add(chunk);
  }
  return result;
}
export function classifyMemory(value) {
  const text = String(value || '');
  if (/(喜欢|不喜欢|讨厌|偏好|爱好|热爱)/.test(text)) return 'preference';
  if (/(正在学习|在学习|专业|课程|考试)/.test(text)) return 'learning';
  if (/(项目|正在做|开发|制作|计划|工作)/.test(text)) return 'project';
  if (/(称呼|叫我|昵称)/.test(text)) return 'identity';
  return 'general';
}
export function isSensitiveMemory(value) {
  return /(病历|诊断|疾病|吃药|药物|抑郁|自杀|性取向|性生活|宗教|政治立场|身份证|银行卡|密码|住址|电话号码|真实姓名|验证码|密钥|token)/i.test(String(value || ''));
}
export function rankRelevantMemories(memories, query, limit = 5) {
  const queryTerms = terms(query);
  if (!queryTerms.size) return [];
  return (Array.isArray(memories) ? memories : []).map((memory, index) => {
    const memoryTerms = terms(memory?.text); let overlap = 0;
    for (const term of queryTerms) if (memoryTerms.has(term)) overlap++;
    const coverage = overlap / Math.max(1, Math.min(queryTerms.size, 8));
    const importance = Math.max(1, Math.min(5, Number(memory?.importance) || 3));
    const ageDays = memory?.createdAt ? Math.max(0, (Date.now() - Date.parse(memory.createdAt)) / 86400000) : 0;
    const recency = Math.max(0, 1 - ageDays / 365);
    return { memory, index, score: coverage * 5 + importance * 0.12 + recency * 0.08, overlap };
  }).filter(item => item.overlap > 0).sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, Math.max(1, Math.min(10, limit))).map(item => item.memory);
}
