// Curated starter knowledge for mainland Chinese internet slang and meme culture.
// Meanings are concise and contextual; uncertain origins are not asserted as facts.
const MEMES = [
{term:'栓Q',aliases:['栓q','栓Q','栓Q了'],category:'谐音/音译',meaning:'来自英语 thank you 的戏谑音译，常用于表达感谢，也可带无奈或反讽语气。',usage:'结合语境判断是真感谢还是无奈吐槽。',reply:'可以轻松回应，不要把它当成正式英文翻译题。'},
{term:'芭比Q了',aliases:['芭比Q了','芭比q了','芭比扣了'],category:'谐音/音译',meaning:'借 BBQ 的音译表达“完了、糟了、事情不妙”。',usage:'常用于夸张地描述翻车、失误或局面失控。',reply:'可以顺势吐槽“这下真烤上了”，但别在真实危机中开玩笑。'},
{term:'蚌埠住了',aliases:['蚌埠住了','蚌埠住','绷不住了'],category:'谐音/变体',meaning:'把“绷不住了”改成近音表达，表示忍不住笑、惊讶或情绪失守。',usage:'多用于搞笑、离谱或令人无语的场景。',reply:'可以接“我也快蚌埠住了”，避免每次都重复同一句。'},
{term:'尊嘟假嘟',aliases:['尊嘟假嘟','尊嘟','假嘟'],category:'谐音/变体',meaning:'“真的假的”的可爱化谐音表达，常带撒娇、卖萌或调侃语气。',usage:'用于表达惊讶、怀疑或半开玩笑地求证。',reply:'可回“尊嘟呀/假嘟呀”，也可以认真核实事实。'},
{term:'雨女无瓜',aliases:['雨女无瓜'],category:'谐音/变体',meaning:'“与你无关”的谐音变体，常用来戏仿夸张的拒绝或不让旁人插手。',usage:'适合轻松玩笑，不适合用来真的排斥群友。',reply:'可接“那我先退到瓜田边上”，注意不要显得刻薄。'},
{term:'耗子尾汁',aliases:['耗子尾汁','好自为之'],category:'谐音/变体',meaning:'把“好自为之”说成近音梗，常用于一本正经地劝告或搞笑收尾。',usage:'常见于戏仿式提醒、调侃。',reply:'可以顺势说“收到，尾汁安排上”，不要冒充严肃训诫。'},
{term:'夺笋',aliases:['夺笋','多损','夺笋啊'],category:'谐音/变体',meaning:'“多损”的谐音梗，形容某个玩笑或行为很损、很会调侃。',usage:'朋友间轻松吐槽时使用。',reply:'可以回“山上的笋都被你夺完了”，不要攻击真实弱点。'},
{term:'我真的会谢',aliases:['我真的会谢','真的会谢'],category:'情绪反应',meaning:'表达无奈、崩溃、被整无语或哭笑不得，常带夸张语气。',usage:'既可能是真烦，也可能只是朋友间的搞笑吐槽。',reply:'先判断对方情绪；轻松场景可接梗，真遇到麻烦先帮忙。'},
{term:'退退退',aliases:['退退退'],category:'动作/反应梗',meaning:'用重复“退”表达拒绝、驱散晦气或对某事强烈不认可。',usage:'常配合夸张语气和动作感使用。',reply:'可幽默回应“好好好，我退到安全区”，不要针对群友本人。'},
{term:'yyds',aliases:['yyds','永远的神','YYDS'],category:'缩写/流行语',meaning:'“永远的神”的拼音首字母缩写，用于夸赞喜欢的人、作品或表现。',usage:'常带粉丝式赞美，也可能是夸张反话。',reply:'可问“这波封神了？”，不必每次都解释缩写。'},
{term:'绝绝子',aliases:['绝绝子'],category:'流行语',meaning:'加强语气的赞叹表达，可表示特别好，也可能在反讽语境中表示离谱。',usage:'需看上下文和标点判断褒贬。',reply:'避免默认一定是夸奖。'},
{term:'破防',aliases:['破防','破大防'],category:'情绪反应',meaning:'心理防线被触动，可能是感动、难过、愤怒，也可能是被戳中笑点。',usage:'不等同于真正的心理危机。',reply:'根据语气回应；若对方明显痛苦，先认真关心。'},
{term:'emo',aliases:['emo','emo了'],category:'情绪表达',meaning:'网络语境中常指情绪低落、伤感或突然陷入消沉。',usage:'有时只是轻微低落，也可能在表达真实困扰。',reply:'不要一律拿来开玩笑；必要时温柔询问对方是否需要倾听。'},
{term:'小丑竟是我自己',aliases:['小丑竟是我自己','小丑是我自己'],category:'情绪反应',meaning:'发现自己误会、期待落空或自作多情时的自嘲。',usage:'通常是自我调侃，不应借机羞辱发言者。',reply:'可轻轻接“剧情反转了”，不要落井下石。'},
{term:'笑不活了',aliases:['笑不活了','笑死我了'],category:'情绪反应',meaning:'表示非常好笑，属于夸张表达。',usage:'通常是积极、轻松的反应。',reply:'可以顺势接梗或问“到底哪里最好笑”。'},
{term:'我裂开了',aliases:['我裂开了','裂开了'],category:'情绪反应',meaning:'表达震惊、崩溃、尴尬或无奈，语气往往夸张。',usage:'结合事件判断是玩笑还是实际挫折。',reply:'可先共情，再看对方是否需要解决方案。'},
{term:'真香',aliases:['真香','真香定律'],category:'经典梗',meaning:'原本不看好或拒绝，后来却喜欢上、接受了，形成反差。',usage:'用于态度反转、口嫌体正直的情境。',reply:'可调侃“嘴上拒绝，身体很诚实”，注意友善。'},
{term:'爷青回',aliases:['爷青回'],category:'怀旧梗',meaning:'“爷的青春回来了”的缩写，表示经典作品、人物或回忆重新出现。',usage:'多用于怀旧、重逢或经典回归。',reply:'可以追问是哪段青春回来了。'},
{term:'爷青结',aliases:['爷青结'],category:'怀旧梗',meaning:'“爷的青春结束了”的缩写，常用于喜欢的作品完结、角色退场或某个时代落幕。',usage:'通常带有不舍或调侃。',reply:'可回应“青春存档了”，别把玩笑误当事实。'},
{term:'DNA动了',aliases:['DNA动了','DNA动'],category:'怀旧/共鸣',meaning:'某个熟悉旋律、画面或梗唤起强烈记忆和本能共鸣。',usage:'常用于经典音乐、动画、游戏或老梗。',reply:'可问“是哪段回忆被唤醒了？”'},
{term:'有内味了',aliases:['有内味了','内味'],category:'评价表达',meaning:'表示某种熟悉的氛围、风格或感觉出来了。',usage:'多用于作品、模仿、场景或熟悉套路。',reply:'可以问“这味儿对了？”'},
{term:'好家伙',aliases:['好家伙'],category:'反应表达',meaning:'表达惊讶、佩服、无语或看热闹的感叹词，褒贬取决于语境。',usage:'可正面也可反讽。',reply:'不要默认对方在赞美。'},
{term:'懂的都懂',aliases:['懂的都懂'],category:'语用梗',meaning:'暗示某些背景或笑点无需明说，有时也用于故作神秘。',usage:'如果缺少上下文，不要假装知道隐藏含义。',reply:'可说“我先不装懂，给我点上下文”。'},
{term:'细说',aliases:['细说','细说什么'],category:'接梗用语',meaning:'表示对某个信息、八卦或说法感兴趣，要求展开讲讲。',usage:'常用于轻松追问，也可能只是起哄。',reply:'可追问具体哪一部分，避免诱导泄露隐私。'},
{term:'急了',aliases:['急了','急急急'],category:'争论梗',meaning:'常用来调侃对方情绪激动，但也容易升级争吵。',usage:'带有挑衅风险，不宜随便给群友贴标签。',reply:'尽量降温，不要帮忙拱火。'},
{term:'典中典',aliases:['典中典','典'],category:'评价梗',meaning:'“经典中的经典”的缩略表达，常指熟悉套路，也可能带讽刺。',usage:'单独一个“典”容易带嘲讽，需结合上下文。',reply:'避免把它用来贬低群友。'},
{term:'下头',aliases:['下头','下头了'],category:'情绪/评价',meaning:'表示好感下降、兴致被打断或觉得某事令人反感。',usage:'可能是轻松吐槽，也可能是真实不适。',reply:'可以询问具体哪里让对方不舒服。'},
{term:'上头',aliases:['上头','上头了'],category:'情绪/评价',meaning:'表示特别投入、兴奋、着迷，也可指冲动或情绪激动。',usage:'根据语境区分喜欢和冲动。',reply:'可以接“看来是真的很有吸引力”。'},
{term:'拿捏',aliases:['拿捏','被拿捏'],category:'流行语',meaning:'表示掌握、搞定某事，或被某种魅力/特点吸引。',usage:'既可表达自信，也可表达被某人事物打动。',reply:'可用“这波稳稳拿捏”轻松回应。'},
{term:'显眼包',aliases:['显眼包'],category:'人物称呼',meaning:'指在人群中很突出、爱表现或行为有趣的人，通常偏调侃或亲昵。',usage:'称呼前先确认对方能接受，避免让人难堪。',reply:'不主动给不熟悉的群友贴这个标签。'},
{term:'抽象',aliases:['搞抽象','太抽象了','抽象'],category:'风格/评价',meaning:'网络语境常指荒诞、离谱、反常规或故意无厘头的表达。',usage:'不等于艺术意义上的抽象，也不总是负面。',reply:'可以轻松接梗，但不要为了抽象而胡乱刷屏。'},
{term:'主打一个',aliases:['主打一个'],category:'句式梗',meaning:'用来概括自己当前的做法、态度或状态，后面通常接一个特点。',usage:'例如“主打一个随缘”“主打一个真诚”。',reply:'可以顺着补全句式，保持自然。'},
{term:'电子榨菜',aliases:['电子榨菜'],category:'生活流行语',meaning:'吃饭或做事时用来陪伴的轻松视频、节目或内容。',usage:'常指下饭、无需高度专注的内容。',reply:'可以推荐轻松内容，但不要假装知道用户的观看偏好。'},
{term:'搭子',aliases:['饭搭子','旅游搭子','游戏搭子','搭子'],category:'生活流行语',meaning:'在某项活动中临时或长期互相陪伴的伙伴，如饭搭子、游戏搭子。',usage:'强调活动伙伴，不必然代表亲密关系。',reply:'可以问“你们是什么项目的搭子？”'},
{term:'班味',aliases:['班味','班味儿'],category:'生活流行语',meaning:'调侃工作带来的疲惫、严肃或职场气息。',usage:'常用于下班、加班、周一等情境。',reply:'可共情打工人的疲惫，不要鼓励过劳。'},
{term:'松弛感',aliases:['松弛感'],category:'生活流行语',meaning:'形容不紧绷、不刻意、从容自然的状态。',usage:'可用于评价穿搭、表达、生活节奏等。',reply:'不要把它变成对焦虑者的指责。'},
{term:'i人/e人',aliases:['i人','e人','i人e人','i人还是e人'],category:'性格网络表达',meaning:'借 MBTI 字母 I/E 简称偏内向/偏外向的人，网络使用常被简化成社交风格标签。',usage:'只是轻松自我描述，不应当作准确心理测评。',reply:'避免根据一条消息给群友下定论。'},
{term:'脆皮大学生',aliases:['脆皮大学生','脆皮'],category:'校园流行语',meaning:'自嘲大学生身体状态或精神状态容易疲惫、受伤、崩溃。',usage:'常用于夸张吐槽熬夜、运动或生活状态。',reply:'可轻松共情，但涉及真实健康问题时认真对待。'},
{term:'特种兵式旅游',aliases:['特种兵式旅游','特种兵旅游'],category:'生活流行语',meaning:'用很短时间、高强度安排多个景点或行程的旅行方式。',usage:'常带有高效、辛苦又有趣的调侃意味。',reply:'可问“这趟打卡了几个点？”'},
{term:'人间清醒',aliases:['人间清醒'],category:'评价表达',meaning:'形容看问题理性、边界清楚、不容易被情绪或幻想带偏。',usage:'也可能被用作反讽，需结合语境。',reply:'不把个人判断包装成绝对真理。'},
{term:'尊重祝福',aliases:['尊重祝福'],category:'语用梗',meaning:'表示不认同但不干涉他人的选择，常带一点无奈或调侃。',usage:'适合讨论个人选择，不适合替代必要的安全提醒。',reply:'可用“尊重你的选择，也祝你顺利”自然回应。'},
{term:'我不理解但我大受震撼',aliases:['我不理解但我大受震撼','不理解但大受震撼'],category:'经典句式',meaning:'表达看不懂某件事却被其冲击到，常用于夸张吐槽。',usage:'多用于离谱、反差明显的场景。',reply:'可以问“是哪一段最震撼？”'},
{term:'给我整不会了',aliases:['给我整不会了','整不会了'],category:'情绪反应',meaning:'表示被某件事弄得困惑、无语或不知道如何回应。',usage:'通常偏轻松，也可能表达真实困惑。',reply:'可先解释清楚，不要只顾着玩梗。'},
{term:'赢麻了',aliases:['赢麻了'],category:'评价梗',meaning:'夸张表示大获全胜或占尽优势，也常用于反讽。',usage:'需要结合前后文判断是否真在庆祝。',reply:'不要把反讽误当事实结论。'},
{term:'寄了',aliases:['寄了','寄'],category:'谐音/缩写',meaning:'“没了/完了”的网络化简写或谐音表达，常用于游戏失败、计划泡汤。',usage:'多为夸张吐槽。',reply:'可以轻松回应“还有补救机会吗？”，现实严重损失则认真处理。'},
{term:'鼠鼠我啊',aliases:['鼠鼠我啊','鼠鼠'],category:'自嘲表达',meaning:'用“鼠鼠”作可爱化自称，常用于自嘲、卖萌或描述自己的小处境。',usage:'语气常是戏谑、委屈或自我调侃。',reply:'可以轻松接话，但不要把它用来贬低别人。'},
{term:'纯路人',aliases:['纯路人','纯路过'],category:'语用梗',meaning:'表面表示自己只是路过的旁观者，网络上有时用于反讽或假装中立。',usage:'不代表发言者真的没有立场。',reply:'不要仅凭这几个字判断其真实身份或立场。'}
];
const normalize = value => String(value || '').toLowerCase().replace(/\\s+/g, '');
export function findChineseMemeMatches(input, limit = 3) {
 const text = normalize(input);
 if (!text) return [];
 return MEMES.map(item => ({item, matched:item.aliases.filter(alias => text.includes(normalize(alias))).sort((a,b)=>b.length-a.length)[0]}))
  .filter(result=>result.matched).sort((a,b)=>b.matched.length-a.matched.length)
  .filter((result,index,all)=>all.findIndex(other=>other.item.term===result.item.term)===index)
  .slice(0,limit).map(result=>result.item);
}
export function getChineseMemeContext(input) {
 const matches=findChineseMemeMatches(input,2);
 if (!matches.length) return '';
 return '【中国大陆网络梗语境参考】以下是本轮文本可能涉及的梗，仅作为理解语境的参考，不要生硬地逐条解释，也不要强行使用：\\n' +
  matches.map(item=>'- '+item.term+'（'+item.category+'）：'+item.meaning+' 使用场景：'+item.usage+' 回应建议：'+item.reply).join('\\n');
}
export function getChineseMemeExplanation(input) {
 const matches=findChineseMemeMatches(input,1);
 if (!matches.length) return '这个词暂时不在我的梗库里。你可以把原句和上下文发给我，我会结合语境判断，不会乱编出处。';
 const item=matches[0];
 return '🧩 梗词：'+item.term+'\\n分类：'+item.category+'\\n意思：'+item.meaning+'\\n使用场景：'+item.usage+'\\n接梗提示：'+item.reply+'\\n\\n梗的意思会随语境变化，别脱离上下文硬套哦。';
}
export function getChineseMemeLibrarySummary() {
 const categories=[...new Set(MEMES.map(item=>item.category))];
 return '🧠 中国大陆网络梗库（首批收录 '+MEMES.length+' 条）\\n分类：'+categories.join('、')+'\\n使用「/梗解释 梗词」查看含义和语境。梗库会逐步扩充，流行程度和含义可能随时间变化。';
}
