const DATA_URLS = {
  ships: 'https://raw.githubusercontent.com/AzurAPI/azurapi-js-setup/master/dist/ships.json',
  equipments: 'https://raw.githubusercontent.com/AzurAPI/azurapi-js-setup/master/dist/equipments.json'
};

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let cachedData = null;
let cachedAt = 0;
let pendingLoad = null;

function toRecords(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value);
  return [];
}

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Game data source returned HTTP ${response.status}`);
  return response.json();
}

export async function loadAzurLaneData({ force = false } = {}) {
  if (!force && cachedData && Date.now() - cachedAt < CACHE_TTL_MS) return cachedData;
  if (pendingLoad) return pendingLoad;

  pendingLoad = (async () => {
    try {
      const [ships, equipments] = await Promise.all([
        fetchJson(DATA_URLS.ships),
        fetchJson(DATA_URLS.equipments)
      ]);
      const next = { ships: toRecords(ships), equipments: toRecords(equipments) };
      if (!next.ships.length || !next.equipments.length) {
        throw new Error('Game data source returned an empty ship or equipment list');
      }
      cachedData = next;
      cachedAt = Date.now();
      return cachedData;
    } catch (error) {
      if (cachedData) return cachedData;
      throw error;
    } finally {
      pendingLoad = null;
    }
  })();

  return pendingLoad;
}

function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s·・_-]/g, '');
}

function namesOf(item) {
  const names = item?.names || {};
  return [names.cn, names.en, names.jp, names.kr, names.code, item?.name, item?.id]
    .filter(Boolean)
    .map(String);
}

function searchRecords(records, query, limit = 5) {
  const q = normalize(query);
  if (!q) return [];
  return records
    .map(item => {
      const names = namesOf(item);
      let score = 0;
      for (const name of names) {
        const n = normalize(name);
        if (n === q) score = Math.max(score, 100);
        else if (n.startsWith(q)) score = Math.max(score, 75);
        else if (n.includes(q) || q.includes(n)) score = Math.max(score, 50);
      }
      return { item, score };
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(result => result.item);
}

function shipName(ship) {
  return ship?.names?.cn || ship?.names?.en || ship?.names?.code || ship?.id || '未知舰船';
}

function equipmentName(equipment) {
  return equipment?.names?.cn || equipment?.names?.en || equipment?.id || '未知装备';
}

function shortStats(stats) {
  if (!stats || typeof stats !== 'object') return '';
  const labels = {
    health: '耐久', firepower: '炮击', torpedo: '雷击', aviation: '航空',
    antiair: '防空', reload: '装填', evasion: '机动', accuracy: '命中',
    antisubmarineWarfare: '反潜', speed: '航速'
  };
  return Object.entries(stats)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .slice(0, 10)
    .map(([key, value]) => `${labels[key] || key} ${value}`)
    .join(' / ');
}

export async function searchShips(query) {
  const data = await loadAzurLaneData();
  return searchRecords(data.ships, query);
}

export async function searchEquipments(query) {
  const data = await loadAzurLaneData();
  return searchRecords(data.equipments, query);
}

export async function describeShip(query) {
  const matches = await searchShips(query);
  if (!matches.length) return `没有在舰船资料库中找到“${query}”。请检查名称，或尝试使用完整舰船名。`;
  if (matches.length > 1 && matches[0].names?.cn !== query) {
    return `找到多个可能的舰船：\n${matches.slice(0, 5).map(ship => `• ${shipName(ship)}（${ship.hullType || '舰种未知'}，${ship.nationality || '阵营未知'}）`).join('\n')}\n请再发送更完整的舰船名称。`;
  }
  const ship = matches[0];
  const stats = ship.stats?.level120Retrofit || ship.stats?.level120 || ship.stats?.level100 || {};
  const skills = (ship.skills || []).slice(0, 4).map(skill => {
    const name = skill.names?.cn || skill.names?.en || '技能';
    return `• ${name}：${String(skill.description || '暂无技能说明').slice(0, 180)}`;
  });
  const slots = (ship.slots || []).map((slot, index) =>
    `${index + 1}. ${slot?.type || '未知装备'}（效率 ${slot?.minEfficiency ?? '?'}%–${slot?.maxEfficiency ?? '?'}%）`
  );
  return [
    `⚓ ${shipName(ship)}`,
    `舰种：${ship.hullType || '未知'}｜阵营：${ship.nationality || '未知'}｜稀有度：${ship.rarity || '未知'}`,
    ship.retrofit ? '可改造：是' : '',
    shortStats(stats) ? `参考属性：${shortStats(stats)}` : '',
    slots.length ? `装备槽位：\n${slots.join('\n')}` : '',
    skills.length ? `主要技能：\n${skills.join('\n')}` : '',
    ship.wikiUrl ? `资料页：${ship.wikiUrl}` : ''
  ].filter(Boolean).join('\n');
}

export async function describeEquipment(query) {
  const matches = await searchEquipments(query);
  if (!matches.length) return `没有在装备资料库中找到“${query}”。请检查名称或尝试简称。`;
  const equipment = matches[0];
  const tiers = equipment.tiers && typeof equipment.tiers === 'object'
    ? Object.entries(equipment.tiers).slice(0, 4).map(([tier, info]) => {
        const stats = shortStats(info?.stats);
        return `• ${tier}${info?.rarity ? `（${info.rarity}）` : ''}${stats ? `：${stats}` : ''}`;
      })
    : [];
  const fits = equipment.fits && typeof equipment.fits === 'object'
    ? Object.entries(equipment.fits).filter(([, value]) => value && value !== '0').slice(0, 8).map(([hull, value]) => `${hull} ${value}`)
    : [];
  return [
    `🧰 ${equipmentName(equipment)}`,
    `类别：${equipment.category || equipment.type?.name || '未知'}｜阵营：${equipment.nationality || '未知'}`,
    tiers.length ? `资料等级：\n${tiers.join('\n')}` : '',
    fits.length ? `适用舰种数据：${fits.join(' / ')}` : '',
    equipment.misc?.obtainedFrom ? `获取方式：${equipment.misc.obtainedFrom}` : '',
    equipment.misc?.notes ? `备注：${String(equipment.misc.notes).slice(0, 240)}` : '',
    equipment.wikiUrl ? `资料页：${equipment.wikiUrl}` : ''
  ].filter(Boolean).join('\n');
}

export async function buildFleetContext(shipNames) {
  const data = await loadAzurLaneData();
  const found = [];
  const missing = [];
  for (const name of shipNames.slice(0, 9)) {
    const matches = searchRecords(data.ships, name, 3);
    if (!matches.length) {
      missing.push(name);
      continue;
    }
    const exact = matches.find(ship => normalize(ship.names?.cn) === normalize(name)) || matches[0];
    found.push({
      name: shipName(exact),
      hullType: exact.hullType,
      nationality: exact.nationality,
      rarity: exact.rarity,
      slots: exact.slots,
      skills: (exact.skills || []).map(skill => ({
        name: skill.names?.cn || skill.names?.en,
        description: skill.description
      }))
    });
  }
  return { found, missing };
}

export async function buildEquipmentContext(shipNameQuery) {
  const data = await loadAzurLaneData();
  const matches = searchRecords(data.ships, shipNameQuery, 3);
  if (!matches.length) return { ship: null, slots: [] };
  const ship = matches.find(item => normalize(item.names?.cn) === normalize(shipNameQuery)) || matches[0];
  const slots = (ship.slots || []).map((slot, index) => {
    const slotName = String(slot?.type || '');
    const target = normalize(slotName);
    const candidates = data.equipments
      .map(equipment => {
        const category = normalize(equipment.category || equipment.type?.name || '');
        const focus = normalize(equipment.type?.focus || '');
        const score = category === target ? 100 : (category && (category.includes(target) || target.includes(category))) ? 70 : (focus && (focus.includes(target) || target.includes(focus))) ? 40 : 0;
        return { equipment, score };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(({ equipment }) => ({
        name: equipmentName(equipment),
        category: equipment.category,
        tiers: Object.entries(equipment.tiers || {}).slice(0, 2).map(([tier, info]) => ({
          tier,
          rarity: info?.rarity,
          stats: info?.stats
        })),
        notes: equipment.misc?.notes,
        wikiUrl: equipment.wikiUrl
      }));
    return {
      slot: index + 1,
      type: slotName,
      efficiency: [slot?.minEfficiency, slot?.maxEfficiency],
      candidates
    };
  });
  return {
    ship: {
      name: shipName(ship),
      hullType: ship.hullType,
      nationality: ship.nationality,
      rarity: ship.rarity,
      skills: (ship.skills || []).map(skill => ({
        name: skill.names?.cn || skill.names?.en,
        description: skill.description
      }))
    },
    slots
  };
}
