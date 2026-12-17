import { addDays, diffDays, fromISO, shortMD, toISO, todayISO } from './dates';
import { inferMotif, newId, type Cloud, type Milestone, type NoteItem, type Task } from './db';

/**
 * 双模 AI 引导引擎：
 * 1. 默认开箱即用：本地语义解析，能提取目标、时间边界、里程碑、资源限制、拆解小任务与回答节奏问题；
 * 2. 填入 DeepSeek / 通义千问 API Key（仅存于本机 localStorage）后自动切换真实大模型。
 */

export type AIProvider = 'deepseek' | 'qwen';

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
}

const KEY = 'foggy_ai_config';

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AIConfig>;
      return { provider: p.provider === 'qwen' ? 'qwen' : 'deepseek', apiKey: p.apiKey ?? '' };
    }
  } catch {
    /* ignore */
  }
  return { provider: 'deepseek', apiKey: '' };
}

export function saveAIConfig(cfg: AIConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
}

const ENDPOINTS: Record<AIProvider, { url: string; model: string }> = {
  deepseek: { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat' },
  qwen: { url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', model: 'qwen-plus' },
};

async function callLLM(system: string, user: string): Promise<string | null> {
  const cfg = loadAIConfig();
  if (!cfg.apiKey.trim()) return null;
  const ep = ENDPOINTS[cfg.provider];
  try {
    const res = await fetch(ep.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: ep.model,
        temperature: 0.4,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content?.trim() ?? null;
  } catch {
    return null;
  }
}

export interface ClarifyPatch {
  goals?: NoteItem[];
  resources?: NoteItem[];
  startDate?: string | null;
  endDate?: string | null;
  milestones?: Milestone[];
  motif?: Cloud['motif'];
  /** 仅在回应用户输入时浮现的 1 句轻盈浮字；若已齐备可为空 */
  reply: string;
}

/** 把常见中文数字（一~三十一）转成阿拉伯数字，便于解析“三天”“十二月二十号” */
function cnToNum(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s);
  const map: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  if (s === '十') return 10;
  if (s.includes('十')) {
    const [a, b] = s.split('十');
    const tens = a ? (map[a] ?? 0) : 1;
    const ones = b ? (map[b] ?? 0) : 0;
    return tens * 10 + ones;
  }
  return map[s] ?? null;
}

/** 从自然语言解析中文日期与时间范围（支持 今天/明天/后天、这周/下周/周X、12月18号到25号、中文数字、月底/年底/N天/N周/N个月） */
function extractDates(text: string, refISO: string): { iso: string; raw: string; index: number }[] {
  const ref = fromISO(refISO);
  const year = ref.getFullYear();
  const curMonth = ref.getMonth() + 1;
  const curDow = (ref.getDay() + 6) % 7; // 周一=0 .. 周日=6
  const found: { iso: string; raw: string; index: number }[] = [];

  const pad = (n: number) => String(n).padStart(2, '0');
  const mk = (m: number, d: number) => {
    const y = m < curMonth - 3 ? year + 1 : year;
    return `${y}-${pad(m)}-${pad(d)}`;
  };

  // 先把常见中文日期数字规范一份副本仅用于数字匹配（保留原索引近似）
  const norm = text.replace(/([一二两三四五六七八九十]{1,3})(?=[月日号天周个])/g, (w) => {
    const n = cnToNum(w);
    return n !== null ? String(n) : w;
  });

  let lastMonth = curMonth;
  let m: RegExpExecArray | null;

  // 1. 完整月日：12月20日 / 12.20 / 12/20 / 12-20
  const mdSpans: [number, number][] = [];
  const reMD = /(\d{1,2})\s*[月./-]\s*(\d{1,2})\s*[日号]?/g;
  while ((m = reMD.exec(norm))) {
    const mo = Number(m[1]);
    const da = Number(m[2]);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      lastMonth = mo;
      mdSpans.push([m.index, m.index + m[0].length]);
      found.push({ iso: mk(mo, da), raw: m[0], index: m.index });
    }
  }

  // 2. 单独的 "25号" / "28日"（即使前面出现过 "12月18号"，后面的 "25号" 也要识别并沿用 12 月！）
  const reD = /(\d{1,2})\s*[号日]/g;
  while ((m = reD.exec(norm))) {
    const insideMD = mdSpans.some(([s, e]) => m!.index >= s && m!.index < e);
    if (insideMD) continue;
    const da = Number(m[1]);
    if (da >= 1 && da <= 31) {
      found.push({ iso: mk(lastMonth, da), raw: m[0], index: m.index });
    }
  }

  // 3. 今天 / 明天 / 后天 / 大后天
  const relWords: [RegExp, number][] = [
    [/今天|今日|现在/g, 0],
    [/明天|明日/g, 1],
    [/大后天/g, 3],
    [/(?<!大)后天/g, 2],
  ];
  for (const [re, delta] of relWords) {
    while ((m = re.exec(norm))) {
      found.push({ iso: addDays(refISO, delta), raw: m[0], index: m.index });
    }
  }

  // 4. (这/本/下)周一~周日 / 星期一~星期天 / 周末
  const dowMap: Record<string, number> = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 };
  const reWeekDay = /(这|本|下)?\s*(?:周|星期|礼拜)\s*([一二三四五六日天末])/g;
  while ((m = reWeekDay.exec(norm))) {
    const prefix = m[1];
    const ch = m[2];
    const targetDow = ch === '末' ? 6 : dowMap[ch];
    let delta = targetDow - curDow;
    if (prefix === '下') delta += 7;
    else if (!prefix && delta < 0) delta += 7;
    found.push({ iso: addDays(refISO, delta), raw: m[0], index: m.index });
  }

  // 5. 月底 / 下月底 / 年底 / 元旦 / 下个月初
  if (/下个?月底/.test(norm)) {
    const d = new Date(year, curMonth + 1, 0);
    found.push({ iso: toISO(d), raw: '下月底', index: norm.indexOf('下') });
  } else if (/月底/.test(norm)) {
    const d = new Date(year, curMonth, 0);
    found.push({ iso: toISO(d), raw: '月底', index: norm.indexOf('月底') });
  }
  if (/下个?月初/.test(norm)) {
    found.push({ iso: toISO(new Date(year, curMonth, 1)), raw: '下月初', index: norm.indexOf('下') });
  }
  if (/年底|今年底/.test(norm)) {
    found.push({ iso: `${year}-12-31`, raw: '年底', index: norm.indexOf('年底') });
  }
  if (/元旦/.test(norm)) {
    found.push({ iso: `${year + 1}-01-01`, raw: '元旦', index: norm.indexOf('元旦') });
  }

  // 6. 相对时长：半个月 / N周 / N天 / N个月（若有已识别起点则从起点顺延，否则从今天顺延）
  const baseForDur = found.length === 1 ? found[0].iso : refISO;
  if (/半个月/.test(norm)) {
    found.push({ iso: addDays(baseForDur, 14), raw: '半个月', index: norm.indexOf('半个月') });
  }
  const reWeeks = /(\d{1,2})\s*(?:周|星期|礼拜)/g;
  while ((m = reWeeks.exec(norm))) {
    found.push({ iso: addDays(baseForDur, Number(m[1]) * 7), raw: m[0], index: m.index });
  }
  const reDays = /(\d{1,2})\s*天/g;
  while ((m = reDays.exec(norm))) {
    found.push({ iso: addDays(baseForDur, Number(m[1])), raw: m[0], index: m.index });
  }
  const reMonths = /(\d{1,2})\s*个月/g;
  while ((m = reMonths.exec(norm))) {
    found.push({ iso: addDays(baseForDur, Number(m[1]) * 30), raw: m[0], index: m.index });
  }

  // 去重按日期排序
  const uniq = new Map<string, { iso: string; raw: string; index: number }>();
  for (const f of found) if (!uniq.has(f.iso)) uniq.set(f.iso, f);
  return [...uniq.values()].sort((a, b) => a.iso.localeCompare(b.iso));
}

/** 2A 对话：把用户一句话聚合成目标、时间流、资源限制 */
export async function clarifyCloud(
  cloud: Cloud,
  input: string,
  focusBranch?: 'goal' | 'resource' | 'time',
): Promise<ClarifyPatch> {
  const today = todayISO();

  // 若用户配置了真实大模型 Key，优先走云端 JSON 结构化解析
  const llmText = await callLLM(
    `你是 Foggy 的温柔引导者，帮用户把模糊想法聚合成三大要素：goals（目标规范，每条不超过10字）、resources（资源/时间条件限制，每条不超过10字）、startDate/endDate（YYYY-MM-DD）、milestones（{date,label}）。
今天是 ${today}。当前云朵：${JSON.stringify({
      title: cloud.title,
      goals: cloud.goals ?? [],
      resources: cloud.resources ?? [],
      startDate: cloud.startDate,
      endDate: cloud.endDate,
      milestones: cloud.milestones ?? [],
    })}。
请严格只输出 JSON：{"addGoals":[string],"addResources":[string],"startDate":string|null,"endDate":string|null,"addMilestones":[{"date":"YYYY-MM-DD","label":string}],"reply":string}。
reply 仅 1 句轻盈简短回应或追问缺失项（不超过24字）；若三项已齐全，reply 留空字符串。`,
    input,
  );

  if (llmText) {
    try {
      const jsonStr = llmText.replace(/^```json\s*|\s*```$/g, '').trim();
      const p = JSON.parse(jsonStr) as {
        addGoals?: string[];
        addResources?: string[];
        startDate?: string | null;
        endDate?: string | null;
        addMilestones?: { date: string; label: string }[];
        reply?: string;
      };
      const goals = [...(cloud.goals ?? []), ...(p.addGoals ?? []).map((t) => ({ id: newId(), text: t.slice(0, 16) }))];
      const resources = [
        ...(cloud.resources ?? []),
        ...(p.addResources ?? []).map((t) => ({ id: newId(), text: t.slice(0, 16) })),
      ];
      const milestones = [
        ...(cloud.milestones ?? []),
        ...(p.addMilestones ?? []).map((m) => ({ id: newId(), date: m.date, label: m.label.slice(0, 10) })),
      ];
      return {
        goals,
        resources,
        startDate: p.startDate ?? cloud.startDate ?? null,
        endDate: p.endDate ?? cloud.endDate ?? null,
        milestones,
        motif: cloud.motif && cloud.motif !== 'cloud' ? cloud.motif : inferMotif(`${cloud.title} ${input}`),
        reply: p.reply ?? '',
      };
    } catch {
      /* 回退到本地解析 */
    }
  }

  // 本地智能解析
  const goals = [...(cloud.goals ?? [])];
  const resources = [...(cloud.resources ?? [])];
  const milestones = [...(cloud.milestones ?? [])];
  let startDate = cloud.startDate ?? null;
  let endDate = cloud.endDate ?? null;

  const dates = extractDates(input, today);
  if (dates.length === 1) {
    const d = dates[0];
    if (!startDate && !endDate) {
      if (/开始|启动|动工/.test(input) && !/结束|截止|之前|前完成|交/.test(input)) {
        startDate = d.iso;
        endDate = addDays(d.iso, 7);
      } else {
        startDate = today;
        endDate = d.iso > today ? d.iso : addDays(today, 7);
      }
    } else if (startDate && endDate && d.iso > startDate && d.iso < endDate) {
      // 落入区间内的日期当作里程碑
      const after = input.slice(d.index + d.raw.length).replace(/^[，,、\s的要]+/, '');
      const label = (after.split(/[，,。；;\s]/)[0] || '关键节点').slice(0, 8);
      milestones.push({ id: newId(), date: d.iso, label });
    } else if (!endDate || d.iso > endDate) {
      endDate = d.iso;
    } else if (d.iso < startDate!) {
      startDate = d.iso;
    }
  } else if (dates.length >= 2) {
    startDate = dates[0].iso;
    endDate = dates[dates.length - 1].iso;
    // 中间日期提取为里程碑
    for (let i = 1; i < dates.length - 1; i++) {
      const d = dates[i];
      const after = input.slice(d.index + d.raw.length).replace(/^[，,、\s的要]+/, '');
      const label = (after.split(/[，,。；;\s]/)[0] || '节点').slice(0, 8);
      if (!milestones.some((x) => x.date === d.iso)) {
        milestones.push({ id: newId(), date: d.iso, label });
      }
    }
  }

  // 按标点切分语义短句，分别归入目标规范或资源限制
  const clauses = input
    .split(/[，,。；;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const cl of clauses) {
    // 纯时间边界短句跳过，避免误塞进目标或资源节点
    const strippedTime = cl
      .replace(/从|到|至|之前|前|内|左右|大概|开始|结束|截止|完成|收尾|交/g, '')
      .replace(/(这|本|下)?(周|星期|礼拜)[一二三四五六日天末]/g, '')
      .replace(/今天|今日|明天|明日|大?后天|月底|下个?月底|下个?月初|年底|今年底|元旦|半个月/g, '')
      .replace(/[一二两三四五六七八九十\d]+[月日号天周个./-]+/g, '')
      .replace(/[\d\s~-]+/g, '');
    if (dates.length > 0 && strippedTime.length <= 1) continue;

    const isResource =
      focusBranch === 'resource' ||
      /每天|每日|小时|分钟|周末|晚上|上午|下午|已有|手头|资料|基础|薄弱|预算|时间|精力|报告|笔记|设备/.test(cl);
    const isGoal =
      focusBranch === 'goal' ||
      /完成|做出|写完|对齐|达到|结构|初稿|通过|掌握|学会|输出|目标|要求|提纲|标准/.test(cl);

    const short = cl.replace(/^(我要|想要|打算|目前|现在|大概|需要)/, '').slice(0, 14);
    if (!short) continue;

    if (isResource && !resources.some((r) => r.text === short)) {
      resources.push({ id: newId(), text: short });
    } else if (isGoal && !goals.some((g) => g.text === short)) {
      goals.push({ id: newId(), text: short });
    } else if (!dates.length) {
      // 兜底：优先补齐缺失的那一侧
      if (!goals.length) goals.push({ id: newId(), text: short });
      else if (!resources.length) resources.push({ id: newId(), text: short });
      else goals.push({ id: newId(), text: short });
    }
  }

  // 决定是否追问缺失项（三要素齐全时 reply 为空，静静亮起 Next）
  let reply = '';
  if (!goals.length) reply = '这一步做到什么程度，才算心里踏实呢？';
  else if (!startDate || !endDate) reply = '大概打算从哪天开始、什么时候收尾？';
  else if (!resources.length) reply = '手头有哪些现成资料，每天大概能留出多少时间呢？';

  const motif = cloud.motif && cloud.motif !== 'cloud' ? cloud.motif : inferMotif(`${cloud.title} ${input}`);

  return { goals, resources, startDate, endDate, milestones, motif, reply };
}

/** 2B 初始任务拆解：生成 4–5 个可实操的漂浮小任务（绝不自动排进时间河） */
export async function suggestTasks(cloud: Cloud): Promise<string[]> {
  const llm = await callLLM(
    `你是 Foggy 的任务拆解助手。根据项目要素，拆出 4 到 5 个具体可实操的小任务，每条 4–9 个汉字。严格只输出 JSON 字符串数组，如 ["梳理文献综述","画系统框架图"]。`,
    JSON.stringify({
      title: cloud.title,
      goals: (cloud.goals ?? []).map((g) => g.text),
      resources: (cloud.resources ?? []).map((r) => r.text),
      startDate: cloud.startDate,
      endDate: cloud.endDate,
      milestones: cloud.milestones ?? [],
    }),
  );
  if (llm) {
    try {
      const arr = JSON.parse(llm.replace(/^```json\s*|\s*```$/g, '').trim()) as unknown;
      if (Array.isArray(arr) && arr.length) {
        return arr.filter((x): x is string => typeof x === 'string').slice(0, 6);
      }
    } catch {
      /* fallback */
    }
  }

  const t = cloud.title;
  if (/毕设|论文|初稿/.test(t)) {
    return ['确定章节结构', '梳理文献综述', '补充调研数据', '画系统框架图', '写核心章节初稿', '整理参考文献'];
  }
  if (/选调|图推|事业编|公考|考试/.test(t)) {
    return ['图推规律梳理', '图推专项刷题', '数量关系高频题', '错题复盘总结', '限时套卷模拟'];
  }
  if (/作品集/.test(t)) {
    return ['挑选核心项目', '整理项目叙事', '补充视觉细节', '统一排版导出'];
  }
  if (/游泳/.test(t)) {
    return ['熟悉水性与换气', '浮板打腿练习', '划手配合换气', '连续游完 50 米'];
  }
  const base = (cloud.goals ?? []).map((g) => g.text.slice(0, 9));
  return base.length >= 3
    ? [...base.slice(0, 4), '复盘与收尾整理']
    : [`梳理「${t.slice(0, 5)}」范围`, '收集参考与资料', '完成核心主体', '细节打磨与收尾'];
}

/** 2B 对话调整小任务（用户主动输入时才响应） */
export async function refineTasksFromChat(
  cloud: Cloud,
  tasks: Task[],
  input: string,
): Promise<{ add?: string[]; removeIds?: string[]; reply: string }> {
  const trimmed = input.trim();
  if (/删|去掉|不要/.test(trimmed)) {
    const hit = tasks.find((t) => trimmed.includes(t.title) || t.title.includes(trimmed.replace(/删掉?|去掉|不要/g, '').trim()));
    if (hit) return { removeIds: [hit.id], reply: `已经把「${hit.title}」融化了` };
  }
  if (/拆|细分/.test(trimmed)) {
    const hit = tasks.find((t) => trimmed.includes(t.title));
    if (hit) {
      return {
        removeIds: [hit.id],
        add: [`${hit.title.slice(0, 5)}（上）`, `${hit.title.slice(0, 5)}（下）`],
        reply: `把「${hit.title}」拆成了两小块，漂在上面啦`,
      };
    }
  }
  const llm = await callLLM(
    `用户正在调整项目「${cloud.title}」的小任务。现有任务：${tasks.map((t) => t.title).join('、')}。
根据用户的话，输出 JSON：{"add":[string],"reply":string}（reply 不超过 22 字，温和简短）。`,
    trimmed,
  );
  if (llm) {
    try {
      const p = JSON.parse(llm.replace(/^```json\s*|\s*```$/g, '').trim()) as { add?: string[]; reply?: string };
      return { add: p.add ?? [], reply: p.reply ?? '新想法已经漂在雾里了' };
    } catch {
      /* fallback */
    }
  }
  // 本地直接把用户说的内容凝成漂浮小任务
  const parts = trimmed
    .split(/[，,、；;\n]+/)
    .map((s) => s.replace(/^(加一个|新增|还有|再加)/, '').trim().slice(0, 12))
    .filter(Boolean);
  return {
    add: parts.length ? parts : [trimmed.slice(0, 12)],
    reply: '已经凝成小任务漂在上面，随时可以拖进时间河',
  };
}

/** 第三层对话：仅在用户主动发问时，结合全部项目和日历节奏回答 */
export async function answerOverviewQuestion(
  clouds: Cloud[],
  tasks: Task[],
  question: string,
): Promise<string> {
  const placed = tasks.filter((t) => t.startDate && t.endDate && !t.done);
  // 统计每天任务数
  const counts = new Map<string, number>();
  for (const t of placed) {
    const span = Math.min(30, diffDays(t.startDate!, t.endDate!) + 1);
    for (let i = 0; i < span; i++) {
      const d = addDays(t.startDate!, i);
      counts.set(d, (counts.get(d) ?? 0) + 1);
    }
  }
  const busy = [...counts.entries()]
    .filter(([, n]) => n >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const llm = await callLLM(
    `你是 Foggy 总览日历的温柔助手。项目：${clouds.map((c) => c.title).join('、')}；未完成已排期任务数：${placed.length}；较满的日期：${busy.map(([d, n]) => `${shortMD(d)}(${n}项)`).join('、') || '暂无'}。
用 1–2 句克制温和的话回答用户（不超过 34 字）。`,
    question,
  );
  if (llm) return llm.slice(0, 48);

  if (busy.length) {
    const dates = busy.map(([d]) => shortMD(d)).join('、');
    return `${dates} 叠的任务偏密，可以按住细线往后挪一两天松口气`;
  }
  if (!placed.length) return '日历里还很空旷，挑一朵云钻进去安放第一步吧';
  return `目前排了 ${placed.length} 件小事，整体节奏挺舒朗的`;
}
