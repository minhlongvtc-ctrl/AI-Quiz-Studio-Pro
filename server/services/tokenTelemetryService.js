const { AsyncLocalStorage } = require('async_hooks');
const { query, queryOne, queryAll, newId } = require('../db/database');

const telemetryStorage = new AsyncLocalStorage();

function runWithTelemetryContext(ctx, fn) {
  const parent = telemetryStorage.getStore() || {};
  return telemetryStorage.run({ ...parent, ...ctx }, fn);
}

function getTelemetryContext() {
  return telemetryStorage.getStore() || {};
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const AGENT_META = {
  studio_summarize: { label: 'Tóm tắt tài liệu (Studio)', group: 'AI Tạo đề từ tài liệu' },
  studio_propose: { label: 'Đề xuất gói bộ đề (Studio)', group: 'AI Tạo đề từ tài liệu' },
  studio_generate: { label: 'Sinh bộ đề từ tài liệu', group: 'AI Tạo đề từ tài liệu' },
  studio_regenerate_question: { label: 'Viết lại câu hỏi (Editor)', group: 'AI Tạo đề từ tài liệu' },
  studio_import: { label: 'Nhập & trích xuất bộ đề (AI)', group: 'AI Tạo đề từ tài liệu' },
  primary_parse: { label: 'Phân tích yêu cầu Tiểu học', group: 'Tiểu học (L1–5)' },
  primary_skinning: { label: 'Viết lại lời văn Toán TH', group: 'Tiểu học (L1–5)' },
  primary_math_ai: { label: 'Soạn Toán Tiểu học (AI)', group: 'Tiểu học (L1–5)' },
  primary_vietnamese: { label: 'Soạn Tiếng Việt Tiểu học', group: 'Tiểu học (L1–5)' },
  primary_reroll: { label: 'Đổi phần / câu Tiểu học', group: 'Tiểu học (L1–5)' },
  secondary_generate: { label: 'Soạn đề THCS (L6–9)', group: 'THCS (L6–9)' },
  secondary_reroll: { label: 'Đổi câu hỏi THCS', group: 'THCS (L6–9)' },
  highschool_generate: { label: 'Soạn đề THPT (L10–12)', group: 'THPT (L10–12)' },
  highschool_reroll: { label: 'Đổi câu hỏi THPT', group: 'THPT (L10–12)' }
};

function getAgentLabel(agentKey) {
  return AGENT_META[agentKey]?.label || agentKey || 'Khác';
}

async function getExchangeRateVnd() {
  try {
    const row = await queryOne(
      "SELECT value FROM ai_telemetry_settings WHERE key = 'usd_to_vnd_rate'"
    );
    const n = Number(row?.value);
    return Number.isFinite(n) && n >= 1000 ? Math.round(n) : 25500;
  } catch {
    return 25500;
  }
}

function normalizeModelKey(rawModel = '') {
  const s = String(rawModel || '').trim().toLowerCase();
  if (!s) return 'gemini-2.5-flash';
  // Strip provider prefix like "openai:" or "models/"
  return s.replace(/^(openai|gemini|github|openrouter|groq):/i, '').replace(/^models\//i, '');
}

async function getAllPricing() {
  const rows = await queryAll(
    'SELECT * FROM ai_model_pricing ORDER BY provider ASC, model_key ASC'
  );
  return rows.map((r) => ({
    modelKey: r.model_key,
    displayName: r.display_name,
    provider: r.provider,
    inputUsdPer1M: Number(r.input_usd_per_1m) || 0,
    outputUsdPer1M: Number(r.output_usd_per_1m) || 0,
    cachedInputUsdPer1M: Number(r.cached_input_usd_per_1m) || 0,
    isFreeTier: Number(r.is_free_tier) === 1,
    updatedAt: r.updated_at
  }));
}

async function resolveModelPricing(modelName, provider = 'gemini') {
  const key = normalizeModelKey(modelName);
  const all = await queryAll('SELECT * FROM ai_model_pricing');
  let match = all.find((r) => r.model_key.toLowerCase() === key);
  if (!match) {
    match = all.find((r) => key.startsWith(r.model_key.toLowerCase()) || r.model_key.toLowerCase().startsWith(key));
  }
  if (!match) {
    // Fallback default rate
    return {
      modelKey: key,
      inputUsdPer1M: provider === 'openai' ? 0.15 : 0.30,
      outputUsdPer1M: provider === 'openai' ? 0.60 : 2.50,
      cachedInputUsdPer1M: 0.03,
      isFreeTier: true
    };
  }
  return {
    modelKey: match.model_key,
    inputUsdPer1M: Number(match.input_usd_per_1m) || 0,
    outputUsdPer1M: Number(match.output_usd_per_1m) || 0,
    cachedInputUsdPer1M: Number(match.cached_input_usd_per_1m) || 0,
    isFreeTier: Number(match.is_free_tier) === 1
  };
}

function computeCostUsd({ inputTokens = 0, outputTokens = 0, cachedTokens = 0, pricing }) {
  const nonCachedIn = Math.max(0, Number(inputTokens) - Number(cachedTokens));
  const cachedIn = Math.max(0, Number(cachedTokens));
  const out = Math.max(0, Number(outputTokens));
  const projectedUsd =
    (nonCachedIn * pricing.inputUsdPer1M +
      cachedIn * pricing.cachedInputUsdPer1M +
      out * pricing.outputUsdPer1M) /
    1_000_000;
  const actualUsd = pricing.isFreeTier ? 0 : projectedUsd;
  return {
    projectedUsd: Number(projectedUsd.toFixed(8)),
    actualUsd: Number(actualUsd.toFixed(8))
  };
}

function extractGeminiUsage(response) {
  const u = response?.usageMetadata || {};
  const inputTokens = Number(u.promptTokenCount) || 0;
  const outputTokens =
    (Number(u.candidatesTokenCount) || 0) + (Number(u.thoughtsTokenCount) || 0);
  const cachedTokens = Number(u.cachedContentTokenCount) || 0;
  const totalTokens = Number(u.totalTokenCount) || inputTokens + outputTokens;
  return { inputTokens, outputTokens, cachedTokens, totalTokens };
}

function extractOpenAIUsage(json) {
  const u = json?.usage || {};
  const inputTokens = Number(u.prompt_tokens) || 0;
  const outputTokens = Number(u.completion_tokens) || 0;
  const cachedTokens = Number(u.prompt_tokens_details?.cached_tokens) || 0;
  const totalTokens = Number(u.total_tokens) || inputTokens + outputTokens;
  return { inputTokens, outputTokens, cachedTokens, totalTokens };
}

/**
 * Ghi nhận 1 lượt gọi AI vào bảng sổ cái ai_token_usage.
 * Fail-safe: không bao giờ throw lỗi làm gián đoạn luồng sinh đề của user.
 */
function recordAiUsage({
  userId = null,
  featureAgent = 'unknown',
  provider = 'gemini',
  model = '',
  inputTokens = 0,
  outputTokens = 0,
  cachedTokens = 0,
  totalTokens = 0,
  latencyMs = 0,
  status = 'success',
  errorMessage = '',
  sourceRef = null,
  metadata = {}
}) {
  // Chụp AsyncLocalStorage context đồng bộ trước khi chạy bất đồng bộ xuống PostgreSQL
  const ctx = getTelemetryContext();
  const resolvedUserId = userId || ctx.userId || null;
  const resolvedAgent =
    featureAgent && featureAgent !== 'unknown'
      ? featureAgent
      : ctx.featureAgent || 'unknown';
  const mergedMeta = { ...(ctx.metadata || {}), ...(metadata || {}) };

  const inTok = Math.max(0, Math.round(Number(inputTokens) || 0));
  const outTok = Math.max(0, Math.round(Number(outputTokens) || 0));
  const cacheTok = Math.max(0, Math.round(Number(cachedTokens) || 0));
  const totTok = Math.max(inTok + outTok, Math.round(Number(totalTokens) || 0));
  const normModel = normalizeModelKey(model);
  const now = new Date().toISOString();

  return (async () => {
    try {
      const pricing = await resolveModelPricing(normModel, provider);
      const { projectedUsd, actualUsd } = computeCostUsd({
        inputTokens: inTok,
        outputTokens: outTok,
        cachedTokens: cacheTok,
        pricing
      });
      const exchangeRate = await getExchangeRateVnd();

      await query(
        `INSERT INTO ai_token_usage
          (id, user_id, feature_agent, provider, model, input_tokens, output_tokens, cached_tokens, total_tokens,
           latency_ms, status, error_message, projected_cost_usd, actual_cost_usd, exchange_rate_vnd, source_ref, metadata_json, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
        [
          newId('tok'),
          resolvedUserId,
          String(resolvedAgent),
          String(provider || 'gemini'),
          normModel,
          inTok,
          outTok,
          cacheTok,
          totTok,
          Math.max(0, Math.round(Number(latencyMs) || 0)),
          status === 'error' ? 'error' : 'success',
          String(errorMessage || '').slice(0, 300),
          projectedUsd,
          actualUsd,
          exchangeRate,
          sourceRef || null,
          JSON.stringify(mergedMeta),
          now
        ]
      );
    } catch (err) {
      console.warn('[tokenTelemetry] Failed to record AI usage:', err?.message);
    }
  })();
}

// ---------- Vietnam (+07:00) Time Bucketing Helpers ----------

function toVnDate(isoOrDate) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  return new Date(d.getTime() + VN_OFFSET_MS);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getIsoWeekKey(vnDate) {
  const d = new Date(Date.UTC(vnDate.getUTCFullYear(), vnDate.getUTCMonth(), vnDate.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad2(weekNo)}`;
}

function getRangeAndBuckets(granularity = 'day') {
  const nowUtc = new Date();
  const nowVn = toVnDate(nowUtc);
  const buckets = [];
  let startUtc;

  if (granularity === 'hour') {
    // 24 giờ gần nhất theo giờ VN
    const endHourVn = new Date(
      Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate(), nowVn.getUTCHours())
    );
    const startHourVn = new Date(endHourVn.getTime() - 23 * 3600 * 1000);
    startUtc = new Date(startHourVn.getTime() - VN_OFFSET_MS);
    for (let i = 0; i < 24; i += 1) {
      const b = new Date(startHourVn.getTime() + i * 3600 * 1000);
      const key = `${b.getUTCFullYear()}-${pad2(b.getUTCMonth() + 1)}-${pad2(b.getUTCDate())} ${pad2(b.getUTCHours())}:00`;
      const label = `${pad2(b.getUTCHours())}h`;
      const fullLabel = `${pad2(b.getUTCHours())}:00 (${pad2(b.getUTCDate())}/${pad2(b.getUTCMonth() + 1)})`;
      buckets.push({ key, label, fullLabel });
    }
  } else if (granularity === 'week') {
    // 12 tuần gần nhất
    const dayStartVn = new Date(
      Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate())
    );
    const startVn = new Date(dayStartVn.getTime() - 11 * 7 * 86400 * 1000);
    startUtc = new Date(startVn.getTime() - VN_OFFSET_MS);
    const seen = new Set();
    for (let i = 0; i < 12; i += 1) {
      const b = new Date(startVn.getTime() + i * 7 * 86400 * 1000);
      const key = getIsoWeekKey(b);
      if (!seen.has(key)) {
        seen.add(key);
        const weekPart = key.split('-')[1];
        buckets.push({ key, label: weekPart, fullLabel: `Tuần ${weekPart} (${b.getUTCFullYear()})` });
      }
    }
  } else if (granularity === 'month') {
    // 12 tháng gần nhất
    const curY = nowVn.getUTCFullYear();
    const curM = nowVn.getUTCMonth();
    const startVn = new Date(Date.UTC(curY, curM - 11, 1));
    startUtc = new Date(startVn.getTime() - VN_OFFSET_MS);
    for (let i = 0; i < 12; i += 1) {
      const b = new Date(Date.UTC(curY, curM - 11 + i, 1));
      const key = `${b.getUTCFullYear()}-${pad2(b.getUTCMonth() + 1)}`;
      buckets.push({
        key,
        label: `T${b.getUTCMonth() + 1}`,
        fullLabel: `Tháng ${pad2(b.getUTCMonth() + 1)}/${b.getUTCFullYear()}`
      });
    }
  } else if (granularity === 'year') {
    // 5 năm gần nhất
    const curY = nowVn.getUTCFullYear();
    const startVn = new Date(Date.UTC(curY - 4, 0, 1));
    startUtc = new Date(startVn.getTime() - VN_OFFSET_MS);
    for (let y = curY - 4; y <= curY; y += 1) {
      buckets.push({ key: String(y), label: String(y), fullLabel: `Năm ${y}` });
    }
  } else {
    // Default: 'day' — 30 ngày gần nhất
    const todayVn = new Date(
      Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate())
    );
    const startVn = new Date(todayVn.getTime() - 29 * 86400 * 1000);
    startUtc = new Date(startVn.getTime() - VN_OFFSET_MS);
    for (let i = 0; i < 30; i += 1) {
      const b = new Date(startVn.getTime() + i * 86400 * 1000);
      const key = `${b.getUTCFullYear()}-${pad2(b.getUTCMonth() + 1)}-${pad2(b.getUTCDate())}`;
      buckets.push({
        key,
        label: `${pad2(b.getUTCDate())}/${pad2(b.getUTCMonth() + 1)}`,
        fullLabel: `Ngày ${pad2(b.getUTCDate())}/${pad2(b.getUTCMonth() + 1)}/${b.getUTCFullYear()}`
      });
    }
  }

  return { startIso: startUtc.toISOString(), buckets };
}

function bucketKeyForTimestamp(isoStr, granularity) {
  const vn = toVnDate(isoStr);
  if (granularity === 'hour') {
    return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())} ${pad2(vn.getUTCHours())}:00`;
  }
  if (granularity === 'week') return getIsoWeekKey(vn);
  if (granularity === 'month') return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}`;
  if (granularity === 'year') return String(vn.getUTCFullYear());
  return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}`;
}

/**
 * Truy vấn tổng hợp AI Token Analytics cho Admin Tab 6
 */
async function getTokenAnalytics({ granularity = 'day', costMode = 'projected', agent = '', model = '' } = {}) {
  const validGranularity = ['hour', 'day', 'week', 'month', 'year'].includes(granularity)
    ? granularity
    : 'day';
  const useActual = costMode === 'actual';
  const exchangeRate = await getExchangeRateVnd();
  const { startIso, buckets } = getRangeAndBuckets(validGranularity);

  const where = ['t.created_at >= $1'];
  const params = [startIso];
  if (agent && agent !== 'all') {
    params.push(agent);
    where.push(`t.feature_agent = $${params.length}`);
  }
  if (model && model !== 'all') {
    params.push(model);
    where.push(`t.model = $${params.length}`);
  }

  const rows = await queryAll(
    `SELECT t.*, u.email AS user_email, u.full_name AS user_name
     FROM ai_token_usage t
     LEFT JOIN users u ON u.id = t.user_id
     WHERE ${where.join(' AND ')}
     ORDER BY t.created_at DESC`,
    params
  );

  // Recompute cost dynamically using latest pricing table so changing pricing immediately reflects in projections
  const pricingList = await getAllPricing();
  const pricingMap = new Map(pricingList.map((p) => [p.modelKey.toLowerCase(), p]));
  const getLivePricing = (modelName, provider) => {
    const key = normalizeModelKey(modelName);
    if (pricingMap.has(key)) return pricingMap.get(key);
    for (const [k, v] of pricingMap.entries()) {
      if (key.startsWith(k) || k.startsWith(key)) return v;
    }
    return {
      modelKey: key,
      inputUsdPer1M: provider === 'openai' ? 0.15 : 0.30,
      outputUsdPer1M: provider === 'openai' ? 0.60 : 2.50,
      cachedInputUsdPer1M: 0.03,
      isFreeTier: true
    };
  };

  const bucketMap = new Map(
    buckets.map((b) => [
      b.key,
      {
        ...b,
        inputTokens: 0,
        outputTokens: 0,
        cachedTokens: 0,
        totalTokens: 0,
        calls: 0,
        errorCalls: 0,
        costUsd: 0,
        costVnd: 0
      }
    ])
  );

  const agentMap = new Map();
  const modelMap = new Map();
  const userMap = new Map();

  let totalInput = 0;
  let totalOutput = 0;
  let totalCached = 0;
  let totalTokens = 0;
  let totalCalls = 0;
  let errorCalls = 0;
  let totalProjectedUsd = 0;
  let totalActualUsd = 0;
  let totalLatency = 0;
  let latencyCount = 0;

  for (const r of rows) {
    const inTok = Number(r.input_tokens) || 0;
    const outTok = Number(r.output_tokens) || 0;
    const cacheTok = Number(r.cached_tokens) || 0;
    const totTok = Number(r.total_tokens) || inTok + outTok;
    const lat = Number(r.latency_ms) || 0;
    const isErr = r.status === 'error';

    const p = getLivePricing(r.model, r.provider);
    const { projectedUsd, actualUsd } = computeCostUsd({
      inputTokens: inTok,
      outputTokens: outTok,
      cachedTokens: cacheTok,
      pricing: p
    });
    const activeUsd = useActual ? actualUsd : projectedUsd;
    const activeVnd = activeUsd * exchangeRate;

    totalInput += inTok;
    totalOutput += outTok;
    totalCached += cacheTok;
    totalTokens += totTok;
    totalCalls += 1;
    if (isErr) errorCalls += 1;
    totalProjectedUsd += projectedUsd;
    totalActualUsd += actualUsd;
    if (lat > 0) {
      totalLatency += lat;
      latencyCount += 1;
    }

    // Time bucket
    const bKey = bucketKeyForTimestamp(r.created_at, validGranularity);
    const bObj = bucketMap.get(bKey);
    if (bObj) {
      bObj.inputTokens += inTok;
      bObj.outputTokens += outTok;
      bObj.cachedTokens += cacheTok;
      bObj.totalTokens += totTok;
      bObj.calls += 1;
      if (isErr) bObj.errorCalls += 1;
      bObj.costUsd += activeUsd;
      bObj.costVnd += activeVnd;
    }

    // Agent breakdown
    const aKey = r.feature_agent || 'unknown';
    if (!agentMap.has(aKey)) {
      agentMap.set(aKey, {
        agent: aKey,
        label: getAgentLabel(aKey),
        group: AGENT_META[aKey]?.group || 'Khác',
        calls: 0,
        errorCalls: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencySum: 0,
        latencyCount: 0,
        costUsd: 0,
        costVnd: 0
      });
    }
    const aObj = agentMap.get(aKey);
    aObj.calls += 1;
    if (isErr) aObj.errorCalls += 1;
    aObj.inputTokens += inTok;
    aObj.outputTokens += outTok;
    aObj.totalTokens += totTok;
    if (lat > 0) {
      aObj.latencySum += lat;
      aObj.latencyCount += 1;
    }
    aObj.costUsd += activeUsd;
    aObj.costVnd += activeVnd;

    // Model breakdown
    const mKey = r.model || 'unknown';
    if (!modelMap.has(mKey)) {
      modelMap.set(mKey, {
        model: mKey,
        provider: r.provider || 'gemini',
        isFreeTier: p.isFreeTier,
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        projectedUsd: 0,
        actualUsd: 0,
        costUsd: 0,
        costVnd: 0
      });
    }
    const mObj = modelMap.get(mKey);
    mObj.calls += 1;
    mObj.inputTokens += inTok;
    mObj.outputTokens += outTok;
    mObj.totalTokens += totTok;
    mObj.projectedUsd += projectedUsd;
    mObj.actualUsd += actualUsd;
    mObj.costUsd += activeUsd;
    mObj.costVnd += activeVnd;

    // User breakdown
    const uKey = r.user_id || 'anonymous';
    if (!userMap.has(uKey)) {
      userMap.set(uKey, {
        userId: r.user_id,
        email: r.user_email || '(Tài khoản đã xóa)',
        fullName: r.user_name || 'Ẩn danh',
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        costVnd: 0,
        lastActiveAt: r.created_at
      });
    }
    const uObj = userMap.get(uKey);
    uObj.calls += 1;
    uObj.inputTokens += inTok;
    uObj.outputTokens += outTok;
    uObj.totalTokens += totTok;
    uObj.costUsd += activeUsd;
    uObj.costVnd += activeVnd;
    if (r.created_at > uObj.lastActiveAt) uObj.lastActiveAt = r.created_at;
  }

  // Revenue in same period (wallet exam charges minus refunds) for Gross Margin insight
  const periodChargedRow = await queryOne(
    "SELECT COALESCE(SUM(ABS(amount_vnd)), 0) AS s FROM wallet_ledger WHERE type = 'exam_charge' AND created_at >= $1",
    [startIso]
  );
  const periodChargedVnd = Number(periodChargedRow?.s) || 0;
  const periodRefundRow = await queryOne(
    "SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'ai_refund' AND created_at >= $1",
    [startIso]
  );
  const periodRefundVnd = Number(periodRefundRow?.s) || 0;
  const netRevenueVnd = Math.max(0, periodChargedVnd - periodRefundVnd);

  const activeCostUsd = useActual ? totalActualUsd : totalProjectedUsd;
  const activeCostVnd = Math.round(activeCostUsd * exchangeRate);
  const projectedCostVnd = Math.round(totalProjectedUsd * exchangeRate);
  const grossMarginVnd = netRevenueVnd - projectedCostVnd;
  const grossMarginPct =
    netRevenueVnd > 0 ? Number((((netRevenueVnd - projectedCostVnd) / netRevenueVnd) * 100).toFixed(1)) : null;

  const series = Array.from(bucketMap.values()).map((b) => ({
    ...b,
    costUsd: Number(b.costUsd.toFixed(6)),
    costVnd: Math.round(b.costVnd)
  }));

  const byAgent = Array.from(agentMap.values())
    .map((a) => ({
      agent: a.agent,
      label: a.label,
      group: a.group,
      calls: a.calls,
      errorCalls: a.errorCalls,
      errorRatePct: a.calls > 0 ? Number(((a.errorCalls / a.calls) * 100).toFixed(1)) : 0,
      inputTokens: a.inputTokens,
      outputTokens: a.outputTokens,
      totalTokens: a.totalTokens,
      avgTokensPerCall: a.calls > 0 ? Math.round(a.totalTokens / a.calls) : 0,
      avgLatencyMs: a.latencyCount > 0 ? Math.round(a.latencySum / a.latencyCount) : 0,
      costUsd: Number(a.costUsd.toFixed(6)),
      costVnd: Math.round(a.costVnd),
      sharePct: totalTokens > 0 ? Number(((a.totalTokens / totalTokens) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const byModel = Array.from(modelMap.values())
    .map((m) => ({
      ...m,
      projectedUsd: Number(m.projectedUsd.toFixed(6)),
      actualUsd: Number(m.actualUsd.toFixed(6)),
      costUsd: Number(m.costUsd.toFixed(6)),
      costVnd: Math.round(m.costVnd),
      sharePct: totalTokens > 0 ? Number(((m.totalTokens / totalTokens) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  const topUsers = Array.from(userMap.values())
    .map((u) => ({
      ...u,
      avgTokensPerCall: u.calls > 0 ? Math.round(u.totalTokens / u.calls) : 0,
      costUsd: Number(u.costUsd.toFixed(6)),
      costVnd: Math.round(u.costVnd),
      sharePct: totalTokens > 0 ? Number(((u.totalTokens / totalTokens) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens)
    .slice(0, 50);

  return {
    granularity: validGranularity,
    costMode: useActual ? 'actual' : 'projected',
    exchangeRateVnd: exchangeRate,
    rangeStartIso: startIso,
    summary: {
      totalTokens,
      inputTokens: totalInput,
      outputTokens: totalOutput,
      cachedTokens: totalCached,
      totalCalls,
      errorCalls,
      successRatePct: totalCalls > 0 ? Number((((totalCalls - errorCalls) / totalCalls) * 100).toFixed(1)) : 100,
      avgTokensPerCall: totalCalls > 0 ? Math.round(totalTokens / totalCalls) : 0,
      avgLatencyMs: latencyCount > 0 ? Math.round(totalLatency / latencyCount) : 0,
      activeCostUsd: Number(activeCostUsd.toFixed(6)),
      activeCostVnd,
      projectedCostUsd: Number(totalProjectedUsd.toFixed(6)),
      projectedCostVnd,
      actualCostUsd: Number(totalActualUsd.toFixed(6)),
      actualCostVnd: Math.round(totalActualUsd * exchangeRate),
      netRevenueVnd,
      grossMarginVnd,
      grossMarginPct
    },
    series,
    byAgent,
    byModel,
    topUsers,
    availableAgents: Object.entries(AGENT_META).map(([key, v]) => ({ key, label: v.label, group: v.group }))
  };
}

async function getUserTokenHistory(userId, { page = 1, limit = 30, agent = '' } = {}) {
  const safeLimit = Math.min(100, Math.max(5, Number(limit) || 30));
  const safePage = Math.max(1, Number(page) || 1);
  const offset = (safePage - 1) * safeLimit;
  const exchangeRate = await getExchangeRateVnd();

  const where = ['user_id = $1'];
  const params = [userId];
  if (agent && agent !== 'all') {
    params.push(agent);
    where.push(`feature_agent = $${params.length}`);
  }
  const whereSql = where.join(' AND ');

  const agg = await queryOne(
    `SELECT
      COUNT(*) AS total_calls,
      COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COALESCE(SUM(total_tokens), 0) AS total_tokens,
      COALESCE(SUM(projected_cost_usd), 0) AS projected_cost_usd,
      COALESCE(SUM(actual_cost_usd), 0) AS actual_cost_usd,
      MAX(created_at) AS last_used_at
     FROM ai_token_usage WHERE ${whereSql}`,
    params
  );

  const itemRows = await queryAll(
    `SELECT * FROM ai_token_usage
     WHERE ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, safeLimit, offset]
  );
  const items = itemRows.map((r) => ({
      id: r.id,
      featureAgent: r.feature_agent,
      agentLabel: getAgentLabel(r.feature_agent),
      provider: r.provider,
      model: r.model,
      inputTokens: Number(r.input_tokens) || 0,
      outputTokens: Number(r.output_tokens) || 0,
      cachedTokens: Number(r.cached_tokens) || 0,
      totalTokens: Number(r.total_tokens) || 0,
      latencyMs: Number(r.latency_ms) || 0,
      status: r.status,
      errorMessage: r.error_message || '',
      projectedCostUsd: Number(r.projected_cost_usd) || 0,
      projectedCostVnd: Math.round((Number(r.projected_cost_usd) || 0) * exchangeRate),
      actualCostUsd: Number(r.actual_cost_usd) || 0,
      actualCostVnd: Math.round((Number(r.actual_cost_usd) || 0) * exchangeRate),
      createdAt: r.created_at
    }));

  return {
    summary: {
      totalCalls: Number(agg?.total_calls) || 0,
      inputTokens: Number(agg?.input_tokens) || 0,
      outputTokens: Number(agg?.output_tokens) || 0,
      totalTokens: Number(agg?.total_tokens) || 0,
      projectedCostUsd: Number((Number(agg?.projected_cost_usd) || 0).toFixed(6)),
      projectedCostVnd: Math.round((Number(agg?.projected_cost_usd) || 0) * exchangeRate),
      actualCostUsd: Number((Number(agg?.actual_cost_usd) || 0).toFixed(6)),
      actualCostVnd: Math.round((Number(agg?.actual_cost_usd) || 0) * exchangeRate),
      lastUsedAt: agg?.last_used_at || null
    },
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(agg?.total_calls) || 0
    },
    items
  };
}

async function getOverviewTokenKpis() {
  const nowUtc = new Date();
  const nowVn = toVnDate(nowUtc);
  const startOfDayVn = new Date(Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate()));
  const startOfMonthVn = new Date(Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), 1));
  const startOfDayIso = new Date(startOfDayVn.getTime() - VN_OFFSET_MS).toISOString();
  const startOfMonthIso = new Date(startOfMonthVn.getTime() - VN_OFFSET_MS).toISOString();
  const exchangeRate = await getExchangeRateVnd();

  const today = await queryOne(
    'SELECT COALESCE(SUM(total_tokens), 0) AS tok, COUNT(*) AS calls FROM ai_token_usage WHERE created_at >= $1',
    [startOfDayIso]
  );
  const month = await queryOne(
    'SELECT COALESCE(SUM(total_tokens), 0) AS tok, COALESCE(SUM(projected_cost_usd), 0) AS p_usd, COALESCE(SUM(actual_cost_usd), 0) AS a_usd, COUNT(*) AS calls FROM ai_token_usage WHERE created_at >= $1',
    [startOfMonthIso]
  );
  const allTime = await queryOne(
    'SELECT COALESCE(SUM(total_tokens), 0) AS tok FROM ai_token_usage'
  );

  return {
    tokensToday: Number(today?.tok) || 0,
    aiCallsToday: Number(today?.calls) || 0,
    tokensMonth: Number(month?.tok) || 0,
    aiCallsMonth: Number(month?.calls) || 0,
    tokensAllTime: Number(allTime?.tok) || 0,
    projectedCostMonthUsd: Number((Number(month?.p_usd) || 0).toFixed(4)),
    projectedCostMonthVnd: Math.round((Number(month?.p_usd) || 0) * exchangeRate),
    actualCostMonthVnd: Math.round((Number(month?.a_usd) || 0) * exchangeRate)
  };
}

async function upsertModelPricing({
  modelKey,
  displayName,
  provider = 'gemini',
  inputUsdPer1M = 0,
  outputUsdPer1M = 0,
  cachedInputUsdPer1M = 0,
  isFreeTier = true
}) {
  const key = normalizeModelKey(modelKey);
  if (!key) throw new Error('Thiếu mã model.');
  const now = new Date().toISOString();
  await query(
    `INSERT INTO ai_model_pricing
      (model_key, display_name, provider, input_usd_per_1m, output_usd_per_1m, cached_input_usd_per_1m, is_free_tier, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (model_key) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      provider = EXCLUDED.provider,
      input_usd_per_1m = EXCLUDED.input_usd_per_1m,
      output_usd_per_1m = EXCLUDED.output_usd_per_1m,
      cached_input_usd_per_1m = EXCLUDED.cached_input_usd_per_1m,
      is_free_tier = EXCLUDED.is_free_tier,
      updated_at = EXCLUDED.updated_at`,
    [
      key,
      String(displayName || key).trim(),
      String(provider || 'gemini').trim().toLowerCase(),
      Math.max(0, Number(inputUsdPer1M) || 0),
      Math.max(0, Number(outputUsdPer1M) || 0),
      Math.max(0, Number(cachedInputUsdPer1M) || 0),
      isFreeTier ? 1 : 0,
      now
    ]
  );
  return getAllPricing();
}

async function updateExchangeRateVnd(rate) {
  const n = Math.round(Number(rate));
  if (!Number.isFinite(n) || n < 1000 || n > 1000000) {
    throw new Error('Tỷ giá USD/VNĐ không hợp lệ.');
  }
  const now = new Date().toISOString();
  await query(
    `INSERT INTO ai_telemetry_settings (key, value, updated_at) VALUES ('usd_to_vnd_rate', $1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
    [String(n), now]
  );
  return n;
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function exportTokenUsageCsv({ granularity = 'day', agent = '', model = '', userId = '' } = {}) {
  const validGranularity = ['hour', 'day', 'week', 'month', 'year'].includes(granularity)
    ? granularity
    : 'day';
  const { startIso } = getRangeAndBuckets(validGranularity);
  const exchangeRate = await getExchangeRateVnd();

  const where = ['t.created_at >= $1'];
  const params = [startIso];
  if (agent && agent !== 'all') {
    params.push(agent);
    where.push(`t.feature_agent = $${params.length}`);
  }
  if (model && model !== 'all') {
    params.push(model);
    where.push(`t.model = $${params.length}`);
  }
  if (userId) {
    params.push(userId);
    where.push(`t.user_id = $${params.length}`);
  }

  const rows = await queryAll(
    `SELECT t.*, u.email AS user_email, u.full_name AS user_name
     FROM ai_token_usage t
     LEFT JOIN users u ON u.id = t.user_id
     WHERE ${where.join(' AND ')}
     ORDER BY t.created_at DESC
     LIMIT 10000`,
    params
  );

  const header = [
    'Thoi gian (UTC+7)',
    'User ID',
    'Email',
    'Ho ten',
    'AI Agent',
    'Provider',
    'Model',
    'Input Tokens',
    'Output Tokens',
    'Cached Tokens',
    'Total Tokens',
    'Do tre (ms)',
    'Trang thai',
    'Chi phi du phong (USD)',
    'Chi phi du phong (VND)',
    'Thuc chi (VND)'
  ];

  const lines = [header.map(csvEscape).join(',')];
  for (const r of rows) {
    const vn = toVnDate(r.created_at);
    const vnStr = `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())} ${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())}:${pad2(vn.getUTCSeconds())}`;
    const projUsd = Number(r.projected_cost_usd) || 0;
    const actUsd = Number(r.actual_cost_usd) || 0;
    lines.push(
      [
        vnStr,
        r.user_id || '',
        r.user_email || '',
        r.user_name || '',
        getAgentLabel(r.feature_agent),
        r.provider,
        r.model,
        r.input_tokens,
        r.output_tokens,
        r.cached_tokens,
        r.total_tokens,
        r.latency_ms,
        r.status,
        projUsd.toFixed(6),
        Math.round(projUsd * exchangeRate),
        Math.round(actUsd * exchangeRate)
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

module.exports = {
  AGENT_META,
  runWithTelemetryContext,
  getTelemetryContext,
  getAgentLabel,
  getExchangeRateVnd,
  getAllPricing,
  upsertModelPricing,
  updateExchangeRateVnd,
  extractGeminiUsage,
  extractOpenAIUsage,
  recordAiUsage,
  getTokenAnalytics,
  getUserTokenHistory,
  getOverviewTokenKpis,
  exportTokenUsageCsv
};
