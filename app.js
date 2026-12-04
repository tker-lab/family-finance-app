const STORAGE_KEY = "family-finance-planner-v4";
const BACKUP_KEY = `${STORAGE_KEY}-backup-latest`;
const BACKUP_LIST_KEY = `${STORAGE_KEY}-backup-list`;
let storageLoadFailed = false;

const monthNames = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
const typeLabels = { income: "収入", expense: "支出", savings: "貯蓄" };
const scopeLabels = { monthly: "月次予算", annual: "年間予算", excluded: "計算外" };
const labelToType = {
  income: "income",
  expense: "expense",
  savings: "savings",
  excludedIncome: "income",
  excludedExpense: "expense",
  deduction: "expense",
  収入: "income",
  支出: "expense",
  貯蓄: "savings",
  計算外収入: "income",
  計算外支出: "expense",
  "控除・固定": "expense",
  生活費: "expense",
};
const labelToScope = { 月次予算: "monthly", 年間予算: "annual", 計算外: "excluded" };
const fixedCategoriesByType = {
  income: ["収入"],
  expense: [],
  savings: [],
};
const savingsCategoryAliases = ["現金貯金", "NISA", "投資", "貯蓄"];
const SAVINGS_CATEGORY = "貯蓄";
const CASH_ASSET_NAME = "現金";
const legacyEmptyAssetNames = ["現金", "NISA", "投資", "不動産", "資産", "その他資産"];
const relationshipOptions = [
  "私", "夫", "妻", "子供", "子供1", "子供2", "子供3", "子供4", "子供5",
  "父", "母", "義父", "義母", "祖父", "祖母", "兄", "弟", "姉", "妹", "孫", "その他",
];
const childRoleAliases = ["子供", "息子", "娘", "長男", "次男", "三男", "長女", "次女", "三女"];
const schoolStageLabels = {
  kindergarten: "幼稚園",
  elementary: "小学校",
  juniorHigh: "中学校",
  highSchool: "高校",
  university: "大学",
};
const schoolTypeLabels = { public: "公立・国立", private: "私立" };
const BASIC_PENSION_ANNUAL = 70608 * 12;
const EMPLOYEE_PENSION_RATE = 5.481 / 1000;
const STANDARD_MONTHLY_REWARD_CAP = 650000;
const DEPENDENT_INCOME_LIMIT = 1300000;
const SHORT_WORKER_EMPLOYEE_PENSION_LINE = 1060000;
const pensionTypeLabels = { auto: "自動判定", first: "第1号", second: "第2号", third: "第3号" };
const defaultEducationPath = {
  kindergarten: "public",
  elementary: "public",
  juniorHigh: "public",
  highSchool: "public",
  university: "public",
};
const educationTemplates = [
  { key: "kindergarten", name: "幼稚園", startAge: 3, years: 3, publicAnnual: 185000, privateAnnual: 350000 },
  { key: "elementary", name: "小学校", startAge: 6, years: 6, publicAnnual: 340000, privateAnnual: 1830000 },
  { key: "juniorHigh", name: "中学校", startAge: 12, years: 3, publicAnnual: 540000, privateAnnual: 1560000 },
  { key: "highSchool", name: "高校", startAge: 15, years: 3, publicAnnual: 600000, privateAnnual: 1030000 },
  { key: "university", name: "大学", startAge: 18, years: 4, publicAnnual: 540000, privateAnnual: 1270000, publicFirstYear: 820000, privateFirstYear: 1510000 },
];
const pieColors = ["#137c72", "#b35b22", "#596f9e", "#8a6d3b", "#24704e", "#a33d3d", "#6f5d8f", "#3b7f9f", "#7a8542", "#9a5c73"];

const defaultMonthlyRules = [];

const defaultAnnualRules = [];

const defaultRewardSettings = {
  monthly: {
    levels: [
      { threshold: 100000, rewards: [""] },
      { threshold: 50000, rewards: [""] },
      { threshold: 0, rewards: [""] },
      { threshold: -50000, rewards: [] },
      { threshold: -100000, rewards: [] },
    ],
  },
  annual: {
    levels: [
      { threshold: 1000000, rewards: [""] },
      { threshold: 500000, rewards: [""] },
      { threshold: 0, rewards: [""] },
      { threshold: -500000, rewards: [] },
      { threshold: -1000000, rewards: [] },
    ],
  },
};

function makeId() {
  if (window.crypto?.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createDefaultRules() {
  const rules = [];
  defaultMonthlyRules.forEach(([type, category, name, budget], index) => {
    rules.push({ id: makeId(), itemId: makeId(), scope: "monthly", type, category, name, startYear: 2026, startMonth: 0, budget, order: index });
  });
  defaultAnnualRules.forEach(([category, name, budget], index) => {
    rules.push({ id: makeId(), itemId: makeId(), scope: "annual", type: "expense", category, name, startYear: 2026, startMonth: 0, budget, order: defaultMonthlyRules.length + index });
  });
  return rules;
}

const defaultData = {
  selectedYear: 2026,
  selectedMonth: 6,
  years: [2026],
  budgetRules: createDefaultRules(),
  monthlyEntries: {},
  annualEntries: {},
  excludedEntries: {},
  sortState: {},
  chartAxis: { monthly: "type", annual: "category", monthlyProgress: "category" },
  activeBudgetScope: "monthly",
  activeActualScope: "monthly",
  periodMode: "single",
  yearFlowMode: "budget",
  rewardScope: "monthly",
  rewardSettings: structuredClone(defaultRewardSettings),
  rewardIncomeMode: { monthly: "exclude", annual: "exclude" },
  rewardLastResult: null,
  lifeCollapsed: {},
  lifePlan: {
    years: 20,
    baseYear: 2026,
    baseMonth: 6,
    assets: [
      { id: "cash", name: "現金", amount: 0, rate: 0, method: "simple" },
    ],
    members: [{ id: "self", name: "本人", role: "本人", gender: "unspecified", birthday: "", retirementAge: 65 }],
    incomeScenarios: [],
    events: [],
  },
};

let state = loadState();

const rewardRouletteRuntime = {
  monthly: { running: false, stopping: false, timer: null, timeout: null, candidates: [], index: 0, rotation: 0, target: 0, targetRotation: 0, result: null },
  annual: { running: false, stopping: false, timer: null, timeout: null, candidates: [], index: 0, rotation: 0, target: 0, targetRotation: 0, result: null },
};

const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 });
const plainNumber = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });

const elements = {
  viewTitle: document.querySelector("#view-title"),
  currentPeriodLabel: document.querySelector("#current-period-label"),
  yearSelect: document.querySelector("#year-select"),
  monthSelect: document.querySelector("#month-select"),
  periodModeSelect: document.querySelector("#period-mode-select"),
  exportDataButton: document.querySelector("#export-data-button"),
  importDataButton: document.querySelector("#import-data-button"),
  importDataInput: document.querySelector("#import-data-input"),
  actualEntryTable: document.querySelector("#actual-entry-table"),
  actualPeriodNote: document.querySelector("#actual-period-note"),
  annualActualMatrix: document.querySelector("#annual-actual-matrix"),
  annualMatrixHeading: document.querySelector("#annual-matrix-heading"),
  annualMatrixBody: document.querySelector("#annual-matrix-body"),
  annualCustomNote: document.querySelector("#annual-custom-note"),
  actualStandardWrap: document.querySelector("#actual-standard-wrap"),
  monthlyAnalysisTable: document.querySelector("#monthly-analysis-table"),
  annualAnalysisTable: document.querySelector("#annual-analysis-table"),
  budgetRuleTable: document.querySelector("#budget-rule-table"),
  dashboardBreakdown: document.querySelector("#dashboard-breakdown"),
  annualCategoryBars: document.querySelector("#annual-category-bars"),
  monthlyProgressBars: document.querySelector("#monthly-progress-bars"),
  annualSummary: document.querySelector("#annual-summary"),
  monthBars: document.querySelector("#month-bars"),
  excludedYtdLabel: document.querySelector("#excluded-ytd-label"),
  excludedYtdTotal: document.querySelector("#excluded-ytd-total"),
  excludedMonthTotal: document.querySelector("#excluded-month-total"),
  excludedMonthLabel: document.querySelector("#excluded-month-label"),
  excludedYearTotal: document.querySelector("#excluded-year-total"),
  excludedMonthBars: document.querySelector("#excluded-month-bars"),
  excludedCategoryList: document.querySelector("#excluded-category-list"),
  excludedDetailTable: document.querySelector("#excluded-detail-table"),
  monthlyPie: document.querySelector("#monthly-pie"),
  annualPie: document.querySelector("#annual-pie"),
  monthlyBalanceChart: document.querySelector("#monthly-balance-chart"),
  annualBalanceChart: document.querySelector("#annual-balance-chart"),
  monthlySheetPie: document.querySelector("#monthly-sheet-pie"),
  annualSheetPie: document.querySelector("#annual-sheet-pie"),
  monthlySheetBalanceChart: document.querySelector("#monthly-sheet-balance-chart"),
  annualSheetBalanceChart: document.querySelector("#annual-sheet-balance-chart"),
  monthlyExpenseComparison: document.querySelector("#monthly-expense-comparison"),
  annualExpenseComparison: document.querySelector("#annual-expense-comparison"),
  monthlyChartAxis: document.querySelector("#monthly-chart-axis"),
  annualChartAxis: document.querySelector("#annual-chart-axis"),
  monthlySheetChartAxis: document.querySelector("#monthly-sheet-chart-axis"),
  annualSheetChartAxis: document.querySelector("#annual-sheet-chart-axis"),
  monthlyProgressAxis: document.querySelector("#monthly-progress-axis"),
  selectAllBudget: document.querySelector("#select-all-budget"),
  selectAllActual: document.querySelector("#select-all-actual"),
  lifeBaseYear: document.querySelector("#life-base-year"),
  lifeBaseMonth: document.querySelector("#life-base-month"),
  lifeMemberTable: document.querySelector("#life-member-table"),
  lifeEducationTable: document.querySelector("#life-education-table"),
  lifeIncomeTable: document.querySelector("#life-income-table"),
  lifePensionTable: document.querySelector("#life-pension-table"),
  lifePensionHelp: document.querySelector("#life-pension-help"),
  lifeAssetTable: document.querySelector("#life-asset-table"),
  lifeContributionTable: document.querySelector("#life-contribution-table"),
  lifeEventTable: document.querySelector("#life-event-table"),
  lifeProjectionTable: document.querySelector("#life-projection-table"),
  lifeAssetHelp: document.querySelector("#life-asset-help"),
  metricMonthBalance: document.querySelector("#metric-month-balance"),
  metricMonthCaption: document.querySelector("#metric-month-caption"),
  metricYearBalance: document.querySelector("#metric-year-balance"),
  metricAnnualLeft: document.querySelector("#metric-annual-left"),
  metricAnnualCaption: document.querySelector("#metric-annual-caption"),
  metricScore: document.querySelector("#metric-score"),
  rewardStatus: document.querySelector("#reward-status"),
  rewardSettingsCaption: document.querySelector("#reward-settings-caption"),
  rewardIncomeMode: document.querySelector("#reward-income-mode"),
  rewardLevels: document.querySelector("#reward-levels"),
  rewardLastResult: document.querySelector("#reward-last-result"),
};

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return structuredClone(defaultData);
  try {
    rememberBackup(raw, "読み込み時の控え");
    return normalizeState(JSON.parse(raw));
  } catch {
    tryRememberUnreadableStorage(raw);
    storageLoadFailed = false;
    return structuredClone(defaultData);
  }
}

function normalizeState(data) {
  const hasBudgetRules = Array.isArray(data.budgetRules) && data.budgetRules.length > 0;
  const budgetRules = hasBudgetRules ? data.budgetRules : createDefaultRules();
  budgetRules.forEach((rule) => {
    if (rule.type === "excludedIncome") {
      rule.scope = "excluded";
      rule.type = "income";
    }
    if (rule.type === "excludedExpense") {
      rule.scope = "excluded";
      rule.type = "expense";
    }
    rule.scope = normalizeScope(scopeLabels[rule.scope] || rule.scope);
    rule.type = normalizeType(typeLabels[rule.type] || rule.type);
    if (rule.type === "expense" && savingsCategoryAliases.includes(rule.category)) {
      rule.type = "savings";
      rule.category = rule.name || rule.category;
    }
    rule.annualTiming = normalizeAnnualTiming(rule.annualTiming);
    rule.scheduledMonth = normalizeScheduledMonth(rule.scheduledMonth);
    rule.endMode = normalizeEndMode(rule.endMode);
    rule.endYear = normalizeRuleEndYear(rule.endYear, rule.startYear);
    rule.endMonth = normalizeEndMonth(rule.endMonth);
  });
  return {
    selectedYear: data.selectedYear || 2026,
    selectedMonth: Number.isInteger(data.selectedMonth) ? data.selectedMonth : 0,
    years: Array.isArray(data.years) && data.years.length ? data.years : [2026],
    budgetRules,
    monthlyEntries: data.monthlyEntries || {},
    annualEntries: data.annualEntries || {},
    excludedEntries: data.excludedEntries || {},
    sortState: data.sortState || {},
    chartAxis: {
      monthly: data.chartAxis?.monthly || "type",
      annual: data.chartAxis?.annual || "category",
      monthlyProgress: data.chartAxis?.monthlyProgress || "category",
      monthlySheet: data.chartAxis?.monthlySheet || "category",
      annualSheet: data.chartAxis?.annualSheet || "category",
    },
    activeBudgetScope: normalizeScope(data.activeBudgetScope || "monthly"),
    activeActualScope: normalizeScope(data.activeActualScope || "monthly"),
    periodMode: data.periodMode === "cumulative" ? "cumulative" : "single",
    yearFlowMode: data.yearFlowMode === "balance" ? "balance" : "budget",
    rewardScope: data.rewardScope === "annual" ? "annual" : "monthly",
    rewardSettings: normalizeRewardSettings(data.rewardSettings),
    rewardIncomeMode: {
      monthly: data.rewardIncomeMode?.monthly === "include" ? "include" : "exclude",
      annual: data.rewardIncomeMode?.annual === "include" ? "include" : "exclude",
    },
    rewardLastResult: data.rewardLastResult || null,
    lifeCollapsed: data.lifeCollapsed || {},
    importHistory: data.importHistory || {},
    lifePlan: normalizeLifePlan(data.lifePlan),
  };
}

function normalizeRewardSettings(value = {}) {
  const result = structuredClone(defaultRewardSettings);
  ["monthly", "annual"].forEach((scope) => {
    const sourceLevels = Array.isArray(value?.[scope]?.levels) ? value[scope].levels : [];
    const legacyLevels = sourceLevels.length === 3
      ? [sourceLevels[2], sourceLevels[1], sourceLevels[0]]
      : sourceLevels;
    result[scope].levels = Array.from({ length: 5 }, (_, index) => {
      const source = legacyLevels[index] || {};
      const fallback = result[scope].levels[index];
      const threshold = Number(source.threshold);
      const rewards = Array.isArray(source.rewards) ? source.rewards.map((item) => String(item || "")) : fallback.rewards;
      return {
        threshold: Number.isFinite(threshold) ? Math.floor(threshold) : fallback.threshold,
        rewards: index < 3 ? (rewards.length ? rewards : [""]) : [],
      };
    });
  });
  return result;
}

function normalizeLifePlan(lifePlan = {}) {
  const defaults = structuredClone(defaultData.lifePlan);
  const assets = Array.isArray(lifePlan.assets) && lifePlan.assets.length ? lifePlan.assets : defaults.assets;
  const members = Array.isArray(lifePlan.members) && lifePlan.members.length ? lifePlan.members : defaults.members;
  const incomeScenarios = Array.isArray(lifePlan.incomeScenarios) ? lifePlan.incomeScenarios : [];
  const events = Array.isArray(lifePlan.events) ? lifePlan.events : [];
  return {
    years: Number(lifePlan.years || defaults.years),
    baseYear: Number(lifePlan.baseYear || defaults.baseYear || 2026),
    baseMonth: Number.isInteger(lifePlan.baseMonth) ? lifePlan.baseMonth : Number(defaults.baseMonth || 0),
    assets: assets
      .map((asset) => ({
        id: asset.id || makeId(),
        name: asset.name || "資産",
        amount: Number(asset.amount || 0),
        rate: Number(asset.rate || 0),
        method: asset.method === "compound" ? "compound" : "simple",
        contributionEndYear: asset.contributionEndYear ? Number(asset.contributionEndYear) : "",
        contributionOverrides: normalizeContributionOverrides(asset.contributionOverrides),
        userAdded: Boolean(asset.userAdded),
      }))
      .filter((asset) => asset.userAdded || !isLegacyEmptyAsset(asset)),
    members: members.map((member, index) => ({
      id: member.id || makeId(),
      name: member.name || (index === 0 ? "本人" : "家族"),
      role: member.role || (index === 0 ? "本人" : "家族"),
      gender: ["male", "female", "unspecified"].includes(member.gender) ? member.gender : "unspecified",
      birthday: member.birthday || "",
      retirementAge: Number(member.retirementAge || 65),
      dependentOf: member.dependentOf || "",
      pensionType: ["auto", "first", "second", "third"].includes(member.pensionType) ? member.pensionType : "auto",
      pensionStartAge: Number(member.pensionStartAge || 65),
      pensionManualAnnual: Number(member.pensionManualAnnual || 0),
      pastEmployeePensionYears: Number(member.pastEmployeePensionYears || 0),
      pastAverageGrossIncome: Number(member.pastAverageGrossIncome || 0),
      educationPath: normalizeEducationPath(member.educationPath),
    })),
    incomeScenarios: incomeScenarios.map((item) => ({
      id: item.id || makeId(),
      startYear: Number(item.startYear || lifePlan.baseYear || defaults.baseYear || 2026),
      memberId: item.memberId || members[0]?.id || "self",
      grossIncome: Number(item.grossIncome || 0),
      dependentOf: item.dependentOf || "",
      rateMode: item.rateMode === "manual" ? "manual" : "auto",
      manualRate: Number(item.manualRate || 0),
    })),
    events: events.map((event) => ({
      id: event.id || makeId(),
      year: Number(event.year || 2026),
      type: normalizeEventType(event.type),
      memberId: event.memberId || "",
      name: event.name || "",
      amount: Number(event.amount || 0),
      templateKey: event.templateKey || "",
    })),
  };
}

function normalizeEducationPath(path = {}) {
  return Object.fromEntries(Object.keys(defaultEducationPath).map((key) => {
    const value = path?.[key] === "private" ? "private" : "public";
    return [key, value];
  }));
}

function isLegacyEmptyAsset(asset) {
  return legacyEmptyAssetNames.includes(asset.name)
    && Number(asset.amount || 0) === 0
    && !asset.userAdded;
}

function saveState() {
  if (storageLoadFailed) return;
  backupCurrentStorage();
  safeSetStorage(STORAGE_KEY, JSON.stringify(state));
}

function backupCurrentStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw || raw === JSON.stringify(state) || !looksLikeUserData(raw)) return;
  rememberBackup(raw, "自動バックアップ");
}

function rememberBackup(raw, label = "自動バックアップ") {
  if (!raw || !looksLikeUserData(raw)) return;
  const backup = { savedAt: new Date().toISOString(), label, raw };
  const list = readBackupList();
  if (list.some((item) => item.raw === raw)) return;
  safeSetStorage(BACKUP_KEY, JSON.stringify(backup));
  list.unshift(backup);
  safeSetStorage(BACKUP_LIST_KEY, JSON.stringify(list.slice(0, 30)));
}

function tryRememberUnreadableStorage(raw) {
  if (!raw) return;
  try {
    safeSetStorage(`${STORAGE_KEY}-unreadable-${Date.now()}`, raw);
  } catch {
    // If storage is already full, the app must still keep running.
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    if (error?.name !== "QuotaExceededError") return false;
    pruneAppStorage();
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

function pruneAppStorage() {
  const removablePrefixes = [`${STORAGE_KEY}-unreadable-`];
  const removableKeys = [BACKUP_KEY, BACKUP_LIST_KEY];
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);
    if (!key) continue;
    if (removableKeys.includes(key) || removablePrefixes.some((prefix) => key.startsWith(prefix))) {
      localStorage.removeItem(key);
    }
  }
}

function readBackupList() {
  try {
    const list = JSON.parse(localStorage.getItem(BACKUP_LIST_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function looksLikeUserData(raw) {
  try {
    const data = JSON.parse(raw);
    const rules = Array.isArray(data.budgetRules) ? data.budgetRules : [];
    const entries = [
      ...Object.values(data.monthlyEntries || {}).flat(),
      ...Object.values(data.annualEntries || {}).flat(),
      ...Object.values(data.excludedEntries || {}).flat(),
    ];
    return rules.length > 0 || entries.some((entry) => Number(entry.actual || 0) || entry.note);
  } catch {
    return false;
  }
}

function scoreRawData(raw) {
  try {
    const data = JSON.parse(raw);
    const rules = Array.isArray(data.budgetRules) ? data.budgetRules : [];
    const entries = [
      ...Object.values(data.monthlyEntries || {}).flat(),
      ...Object.values(data.annualEntries || {}).flat(),
      ...Object.values(data.excludedEntries || {}).flat(),
    ];
    const actualCount = entries.filter((entry) => Number(entry.actual || 0)).length;
    const noteCount = entries.filter((entry) => entry.note).length;
    return rules.length + actualCount * 10 + noteCount * 3;
  } catch {
    return 0;
  }
}

function summarizeRawData(raw) {
  try {
    const data = JSON.parse(raw);
    const rules = Array.isArray(data.budgetRules) ? data.budgetRules : [];
    const entries = [
      ...Object.values(data.monthlyEntries || {}).flat(),
      ...Object.values(data.annualEntries || {}).flat(),
      ...Object.values(data.excludedEntries || {}).flat(),
    ];
    const actualCount = entries.filter((entry) => Number(entry.actual || 0)).length;
    const noteCount = entries.filter((entry) => entry.note).length;
    const year = data.selectedYear || "年不明";
    const month = Number.isInteger(data.selectedMonth) ? `${data.selectedMonth + 1}月` : "月不明";
    return `${year}年 ${month} / 予算${rules.length}行 / 実績入力${actualCount}行 / メモ${noteCount}件`;
  } catch {
    return "内容を読み取れない控え";
  }
}

function readBackupEnvelope(raw, fallbackLabel) {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.raw) return parsed;
  } catch {
    // The value may be the app state itself.
  }
  return { savedAt: "", label: fallbackLabel, raw };
}

function collectRestoreCandidates() {
  const candidates = [];
  const seen = new Set();
  const addCandidate = (candidate, source) => {
    if (!candidate?.raw || seen.has(candidate.raw) || !looksLikeUserData(candidate.raw)) return;
    seen.add(candidate.raw);
    candidates.push({
      source,
      label: candidate.label || source,
      savedAt: candidate.savedAt || "",
      raw: candidate.raw,
      score: scoreRawData(candidate.raw),
      summary: summarizeRawData(candidate.raw),
    });
  };

  const latest = localStorage.getItem(BACKUP_KEY);
  if (latest) addCandidate(readBackupEnvelope(latest, "最新バックアップ"), "最新バックアップ");

  readBackupList().forEach((candidate, index) => addCandidate(candidate, `履歴${index + 1}`));

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key || !key.includes(STORAGE_KEY)) continue;
    const value = localStorage.getItem(key);
    if (!value) continue;
    const envelope = key === STORAGE_KEY ? { savedAt: "", label: "現在の保存データ", raw: value } : readBackupEnvelope(value, key);
    addCandidate(envelope, key);
  }

  return candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return String(b.savedAt).localeCompare(String(a.savedAt));
  });
}

function restoreLatestBackup() {
  const candidates = collectRestoreCandidates();
  if (!candidates.length) {
    alert("復元できる控えが見つかりませんでした。同じブラウザ・同じURLで開いているか確認してください。");
    return;
  }
  const lines = candidates.map((candidate, index) => {
    const savedAt = candidate.savedAt ? new Date(candidate.savedAt).toLocaleString("ja-JP") : "日時不明";
    return `${index + 1}. ${candidate.label} / ${savedAt} / ${candidate.summary}`;
  });
  const answer = prompt(`復元候補を選んでください。\n\n${lines.join("\n")}\n\n番号を入力してOKを押してください。`);
  if (!answer) return;
  const backup = candidates[Number(answer) - 1];
  if (!backup?.raw) {
    alert("番号が正しくありません。もう一度「復元」を押してください。");
    return;
  }
  const ok = confirm(`この控えを復元しますか？\n${backup.summary}`);
  if (!ok) return;
  localStorage.setItem(STORAGE_KEY, backup.raw);
  storageLoadFailed = false;
  state = normalizeState(JSON.parse(backup.raw));
  render();
}

function exportCurrentData() {
  const raw = JSON.stringify(state, null, 2);
  const blob = new Blob([raw], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  link.href = url;
  link.download = `family-finance-data-${date}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function importDataFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const imported = normalizeState(JSON.parse(String(reader.result || "")));
      const ok = confirm("読み込んだデータで現在の入力内容を置き換えますか？ 現在の内容は復元用に控えを残します。");
      if (!ok) return;
      backupCurrentStorage();
      state = imported;
      safeSetStorage(STORAGE_KEY, JSON.stringify(state));
      render();
      alert("データを読み込みました。");
    } catch {
      alert("読み込みに失敗しました。書き出したJSONファイルを選んでください。");
    } finally {
      elements.importDataInput.value = "";
    }
  });
  reader.readAsText(file);
}

function monthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function periodValue(year, monthIndex) {
  return Number(year) * 12 + Number(monthIndex);
}

function ruleStartValue(rule) {
  return periodValue(rule.startYear, rule.startMonth);
}

function selectedPeriodValue() {
  return periodValue(state.selectedYear, state.selectedMonth);
}

function normalizeScheduledMonth(value) {
  const month = Number(value);
  return Number.isInteger(month) && month >= 0 && month <= 11 ? month : 11;
}

function normalizeAnnualTiming(value) {
  return value === "scheduled" ? "scheduled" : "yearRound";
}

function normalizeEndMode(value) {
  return value === "month" ? "month" : "none";
}

function normalizeRuleEndYear(value, fallback = 2026) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= 9999 ? year : Number(fallback || 2026);
}

function normalizeEndMonth(value) {
  const month = Number(value);
  return Number.isInteger(month) && month >= 0 && month <= 11 ? month : 11;
}

function ruleEndValue(rule) {
  if (normalizeEndMode(rule.endMode) !== "month") return Infinity;
  return periodValue(normalizeRuleEndYear(rule.endYear, rule.startYear), normalizeEndMonth(rule.endMonth));
}

function getEffectiveRules(scope, year, monthIndex) {
  const target = periodValue(year, monthIndex);
  const grouped = new Map();
  state.budgetRules
    .filter((rule) => rule.scope === scope && ruleStartValue(rule) <= target)
    .forEach((rule) => {
      const current = grouped.get(rule.itemId);
      if (!current || ruleStartValue(rule) >= ruleStartValue(current)) grouped.set(rule.itemId, rule);
    });
  return [...grouped.values()]
    .filter((rule) => !rule.deleted && ruleEndValue(rule) >= target)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function getRulesByScope(scope) {
  return state.budgetRules.filter((rule) => rule.scope === scope);
}

function entryStorage(scope) {
  if (scope === "monthly") return state.monthlyEntries;
  if (scope === "annual") return state.annualEntries;
  return state.excludedEntries;
}

function ensureEntries(scope, year, monthIndex) {
  const key = monthKey(year, monthIndex);
  const storage = entryStorage(scope);
  if (!storage[key]) storage[key] = [];
  const entries = storage[key];
  const activeRules = getEffectiveRules(scope, year, monthIndex);
  activeRules.forEach((rule) => {
    if (!entries.some((entry) => entry.itemId === rule.itemId)) {
      entries.push({ id: makeId(), itemId: rule.itemId, actual: 0, order: rule.order ?? entries.length });
    }
  });
  return entries.filter((entry) => !entry.deleted);
}

function getEntryRule(scope, entry, year, monthIndex) {
  const active = getEffectiveRules(scope, year, monthIndex);
  const current = active.find((rule) => rule.itemId === entry.itemId);
  if (current || scope !== "annual") return current;
  return state.budgetRules
    .filter((rule) => rule.scope === "annual" && rule.itemId === entry.itemId && !rule.deleted && ruleStartValue(rule) <= periodValue(year, 11))
    .sort((a, b) => ruleStartValue(b) - ruleStartValue(a))[0];
}

function getEntryItem(scope, entry, year, monthIndex) {
  if (entry.userAdded) {
    return {
      id: entry.itemId,
      itemId: entry.itemId,
      scope,
      type: normalizeType(entry.customType || "expense"),
      category: entry.customCategory || "",
      name: entry.customName || "",
      budget: Number(entry.customBudget || 0),
      order: entry.order ?? 9999,
    };
  }
  return getEntryRule(scope, entry, year, monthIndex);
}

function getAnnualActualForYear(year, itemId) {
  return getAnnualActualThroughMonth(year, 11, itemId);
}

function getAnnualActualThroughMonth(year, endMonthIndex, itemId) {
  return monthNames.slice(0, endMonthIndex + 1).reduce((sum, _, monthIndex) => {
    const entries = state.annualEntries[monthKey(year, monthIndex)] || [];
    return sum + entries.filter((entry) => !entry.deleted && entry.itemId === itemId).reduce((entrySum, entry) => entrySum + Number(entry.actual || 0), 0);
  }, 0);
}

function summarizeMonth(year, monthIndex) {
  const entries = ensureEntries("monthly", year, monthIndex);
  const items = entries
    .map((entry) => {
      const rule = getEntryItem("monthly", entry, year, monthIndex);
      if (!rule) return null;
      return {
        ...rule,
        entryId: entry.id,
        actual: Number(entry.actual || 0),
        entryOrder: entry.userAdded ? (entry.order ?? rule.order ?? 0) : (rule.order ?? entry.order ?? 0),
        entrySelected: Boolean(entry.selected),
        userAdded: Boolean(entry.userAdded),
        note: entry.note || "",
        noteOpen: Boolean(entry.noteOpen),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.entryOrder - b.entryOrder);

  const calculatedItems = items.filter(isCalculatedType);
  const incomeBudget = sumSigned(calculatedItems, "budget", "income");
  const incomeActual = sumSigned(calculatedItems, "actual", "income");
  const outflowItems = calculatedItems.filter((item) => isOutflowType(item.type));
  const expenseBudget = Math.abs(sumSigned(outflowItems, "budget"));
  const expenseActual = Math.abs(sumSigned(outflowItems, "actual"));
  const budgetBalance = sumSigned(calculatedItems, "budget");
  const actualBalance = sumSigned(calculatedItems, "actual");

  return {
    items,
    incomeBudget,
    incomeActual,
    expenseBudget,
    expenseActual,
    budgetBalance,
    actualBalance,
    variance: actualBalance - budgetBalance,
    score: calculateScore(expenseBudget, expenseActual),
  };
}

function summarizeMonthRange(year, endMonthIndex) {
  const grouped = new Map();
  for (let monthIndex = 0; monthIndex <= endMonthIndex; monthIndex += 1) {
    summarizeMonth(year, monthIndex).items.forEach((item) => {
      const key = `${item.scope}:${item.type}:${item.category}:${item.name}`;
      const current = grouped.get(key) || { ...item, budget: 0, actual: 0 };
      current.budget += Number(item.budget || 0);
      current.actual += Number(item.actual || 0);
      grouped.set(key, current);
    });
  }
  const items = [...grouped.values()];
  const calculatedItems = items.filter(isCalculatedType);
  const incomeBudget = sumSigned(calculatedItems, "budget", "income");
  const incomeActual = sumSigned(calculatedItems, "actual", "income");
  const outflowItems = calculatedItems.filter((item) => isOutflowType(item.type));
  const expenseBudget = Math.abs(sumSigned(outflowItems, "budget"));
  const expenseActual = Math.abs(sumSigned(outflowItems, "actual"));
  const budgetBalance = sumSigned(calculatedItems, "budget");
  const actualBalance = sumSigned(calculatedItems, "actual");
  return {
    items,
    incomeBudget,
    incomeActual,
    expenseBudget,
    expenseActual,
    budgetBalance,
    actualBalance,
    variance: actualBalance - budgetBalance,
    score: calculateScore(expenseBudget, expenseActual),
  };
}

function selectedMonthlySummary() {
  return state.periodMode === "cumulative"
    ? summarizeMonthRange(state.selectedYear, state.selectedMonth)
    : summarizeMonth(state.selectedYear, state.selectedMonth);
}

function periodCaption() {
  return state.periodMode === "cumulative"
    ? `${state.selectedYear}年1月〜${monthNames[state.selectedMonth]}`
    : `${state.selectedYear}年${monthNames[state.selectedMonth]}`;
}

function summarizeAnnualEntries(year, monthIndex) {
  const endMonthIndex = state.periodMode === "cumulative" ? monthIndex : 11;
  return summarizeScopedEntries("annual", year, monthIndex)
    .map((entry) => {
      return {
        ...entry,
        annualActual: getAnnualActualThroughMonth(year, endMonthIndex, entry.itemId),
      };
    })
    .sort((a, b) => a.entryOrder - b.entryOrder);
}

function annualActualPeriodItems(year, endMonthIndex, startMonthIndex = 0) {
  const items = [];
  for (let monthIndex = startMonthIndex; monthIndex <= endMonthIndex; monthIndex += 1) {
    items.push(...summarizeScopedEntries("annual", year, monthIndex));
  }
  return items.filter(isCalculatedType);
}

function selectedPeriodSummary() {
  const monthly = selectedMonthlySummary();
  const annual = annualActualPeriodItems(
    state.selectedYear,
    state.selectedMonth,
    state.periodMode === "cumulative" ? 0 : state.selectedMonth,
  );
  const annualIncomeActual = sumByType(annual, "income", "actual");
  const annualExpenseActual = annual
    .filter((item) => isOutflowType(item.type))
    .reduce((sum, item) => sum + Number(item.actual || 0), 0);
  const incomeActual = monthly.incomeActual + annualIncomeActual;
  const expenseActual = monthly.expenseActual + annualExpenseActual;
  return {
    monthlyIncomeActual: monthly.incomeActual,
    annualIncomeActual,
    monthlyExpenseActual: monthly.expenseActual,
    annualExpenseActual,
    incomeActual,
    expenseActual,
    actualBalance: incomeActual - expenseActual,
  };
}

function summarizeScopedEntries(scope, year, monthIndex) {
  const entries = ensureEntries(scope, year, monthIndex);
  return entries
    .map((entry) => {
      const rule = getEntryItem(scope, entry, year, monthIndex);
      if (!rule) return null;
      return {
        ...rule,
        entryId: entry.id,
        actual: Number(entry.actual || 0),
        entryOrder: entry.userAdded ? (entry.order ?? rule.order ?? 0) : (rule.order ?? entry.order ?? 0),
        entrySelected: Boolean(entry.selected),
        userAdded: Boolean(entry.userAdded),
        note: entry.note || "",
        noteOpen: Boolean(entry.noteOpen),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.entryOrder - b.entryOrder);
}

function summarizeYear(year) {
  const monthly = monthNames.map((_, index) => summarizeMonth(year, index));
  const monthlyBudgetBalance = monthly.reduce((sum, item) => sum + item.budgetBalance, 0);
  const monthlyActualBalance = monthly.reduce((sum, item) => sum + item.actualBalance, 0);
  const monthlyForecastBalance = monthly.reduce((sum, item, index) => {
    return sum + (index <= state.selectedMonth ? item.actualBalance : item.budgetBalance);
  }, 0);
  const annualRulesByItem = new Map();
  monthNames.forEach((_, monthIndex) => {
    getEffectiveRules("annual", year, monthIndex).forEach((rule) => annualRulesByItem.set(rule.itemId, rule));
  });
  const annualRules = [...annualRulesByItem.values()];
  const calculatedAnnualRules = annualRules.filter(isCalculatedType);
  const customAnnualItems = annualActualPeriodItems(year, state.selectedMonth).filter((item) => item.userAdded);
  const annualBudget = calculatedAnnualRules.filter((rule) => isOutflowType(rule.type))
    .reduce((sum, rule) => sum + Number(rule.budget || 0), 0);
  const annualActual = calculatedAnnualRules.filter((rule) => isOutflowType(rule.type))
    .reduce((sum, rule) => sum + getAnnualActualThroughMonth(year, state.selectedMonth, rule.itemId), 0)
    + customAnnualItems.filter((item) => isOutflowType(item.type)).reduce((sum, item) => sum + Number(item.actual || 0), 0);
  const annualBudgetBalance = calculatedAnnualRules.reduce((sum, rule) => sum + signedAmount(rule, "budget"), 0);
  const annualActualBalance = calculatedAnnualRules.reduce((sum, rule) => {
    return sum + signedAmount({ ...rule, annualActual: getAnnualActualThroughMonth(year, state.selectedMonth, rule.itemId) }, "annualActual");
  }, 0) + sumSigned(customAnnualItems, "actual");
  const annualForecastBalance = calculatedAnnualRules.reduce((sum, rule) => sum + annualRuleForecastSigned(rule, year), 0)
    + sumSigned(customAnnualItems, "actual");
  const categories = annualRules.map((rule) => ({ ...rule, actual: getAnnualActualThroughMonth(year, state.selectedMonth, rule.itemId) }));

  return {
    monthly,
    annualRules,
    monthlyBudgetBalance,
    monthlyActualBalance,
    monthlyForecastBalance,
    annualBudget,
    annualActual,
    annualBudgetBalance,
    annualActualBalance,
    annualForecastBalance,
    annualLeft: annualBudget - annualActual,
    yearBudgetBalance: monthlyBudgetBalance + annualBudgetBalance,
    yearActualBalance: monthlyForecastBalance + annualForecastBalance,
    categories,
  };
}

function annualRuleForecastSigned(rule, year) {
  const actual = getAnnualActualThroughMonth(year, state.selectedMonth, rule.itemId);
  if (normalizeAnnualTiming(rule.annualTiming) === "yearRound") {
    const forecastAmount = Math.max(Number(rule.budget || 0), actual);
    return signedAmount({ ...rule, forecastAmount }, "forecastAmount");
  }
  if (actual !== 0) return signedAmount({ ...rule, annualActual: actual }, "annualActual");
  if (normalizeScheduledMonth(rule.scheduledMonth) > state.selectedMonth) return signedAmount(rule, "budget");
  return 0;
}

function sumByType(items, type, field) {
  return items.filter((item) => item.type === type).reduce((total, item) => total + Number(item[field] || 0), 0);
}

function signedAmount(item, field) {
  const amount = Number(item[field] || 0);
  return item.type === "income" ? amount : -amount;
}

function isCalculatedType(item) {
  return item.scope !== "excluded" && (item.type === "income" || item.type === "expense" || item.type === "savings");
}

function isOutflowType(type) {
  return type === "expense" || type === "savings";
}

function typeSign(type) {
  return type === "income" ? 1 : -1;
}

function typeOrder(type) {
  if (type === "income") return 0;
  if (type === "expense") return 1;
  if (type === "savings") return 2;
  return 3;
}

function diffAmount(item) {
  const sign = typeSign(item.type);
  return sign === 1
    ? Number(item.actual || 0) - Number(item.budget || 0)
    : Number(item.budget || 0) - Number(item.actual || 0);
}

function actualDiffAmount(item) {
  const actual = item.scope === "annual" ? Number(item.annualActual || 0) : Number(item.actual || 0);
  return typeSign(item.type) === 1
    ? actual - Number(item.budget || 0)
    : Number(item.budget || 0) - actual;
}

function attachNumberInput(input) {
  input.addEventListener("keydown", (event) => {
    if (["e", "E", "+", "-", "."].includes(event.key)) event.preventDefault();
  });
  input.addEventListener("input", () => {
    const parsed = parseNumberInput(input.value);
    input.value = parsed ? plainNumber.format(parsed) : "";
  });
  input.addEventListener("blur", () => {
    input.value = formatInputNumber(input.value);
  });
}

function parseNumberInput(value) {
  const digits = String(value ?? "").replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function formatInputNumber(value) {
  const parsed = parseNumberInput(value);
  return parsed ? plainNumber.format(parsed) : "";
}

function sumSigned(items, field, type = null) {
  return items
    .filter((item) => !type || item.type === type)
    .reduce((total, item) => total + signedAmount(item, field), 0);
}

function calculateScore(budget, actual) {
  if (budget <= 0) return 0;
  const over = actual - budget;
  if (over <= 0) return 100;
  const ratio = over / budget;
  if (ratio <= 0.05) return 80;
  if (ratio <= 0.1) return 60;
  if (ratio <= 0.2) return 40;
  if (ratio <= 0.3) return 20;
  if (ratio <= 0.4) return 10;
  return 0;
}

function render() {
  ensureBudgetScopeHasAtLeastOneRule(state.activeBudgetScope || "monthly");
  ensureBudgetScopeHasAtLeastOneRule(state.activeActualScope || "monthly");
  ensureEducationTemplateEvents();
  saveState();
  renderSelectors();
  renderTabs();
  renderActualEntryTable();
  renderMonthlyAnalysisTable();
  renderAnnualAnalysisTable();
  renderBudgetRuleTable();
  renderDashboard();
  renderRewards();
  renderAnnual();
  renderExcludedAnnual();
  renderPies();
  renderAnalysisCharts();
  renderLifePlan();
}

function activateView(viewName) {
  const button = document.querySelector(`.nav-button[data-view="${viewName}"]`);
  const view = document.querySelector(`#${viewName}-view`);
  if (!button || !view) return;
  document.querySelectorAll(".nav-button").forEach((item) => item.classList.remove("active"));
  document.querySelectorAll(".view").forEach((item) => item.classList.remove("active-view"));
  button.classList.add("active");
  view.classList.add("active-view");
  elements.viewTitle.textContent = button.textContent.trim();
  document.body.classList.toggle("life-mode", viewName === "life");
  document.body.classList.toggle("excluded-mode", viewName === "excluded");
  renderSelectors();
}

function renderTabs() {
  document.querySelectorAll('[data-tab-group="budget"]').forEach((button) => {
    button.classList.toggle("active", button.dataset.scope === state.activeBudgetScope);
  });
  document.querySelectorAll('[data-tab-group="actual"]').forEach((button) => {
    button.classList.toggle("active", button.dataset.scope === state.activeActualScope);
  });
}

function uniqueActiveValues(field) {
  const values = state.budgetRules.filter((rule) => !rule.deleted && rule[field]).map((rule) => rule[field]);
  return [...new Set(values)].sort((a, b) => String(a).localeCompare(String(b), "ja"));
}

function categoryCandidates(scope, type) {
  const fixed = fixedCategoriesByType[type] || [];
  const existing = state.budgetRules
    .filter((rule) => !rule.deleted && rule.scope === scope && rule.type === type && rule.category)
    .map((rule) => rule.category);
  return [...new Set([...fixed, ...existing])].sort((a, b) => String(a).localeCompare(String(b), "ja"));
}

function nameCandidates(scope, type, category) {
  return [...new Set(state.budgetRules
    .filter((rule) => !rule.deleted && rule.scope === scope && rule.type === type && rule.category === category && rule.name)
    .map((rule) => rule.name))]
    .sort((a, b) => String(a).localeCompare(String(b), "ja"));
}

function attachSuggestions(input, getValues, onPick) {
  const wrapper = document.createElement("div");
  wrapper.className = "suggestion-wrap";
  input.parentNode.insertBefore(wrapper, input);
  wrapper.append(input);

  const menu = document.createElement("div");
  menu.className = "suggestion-menu";
  wrapper.append(menu);

  const show = () => {
    if (input.disabled) return;
    const current = input.value.trim();
    const values = [...new Set(getValues().filter((value) => value && value !== current))];
    menu.innerHTML = "";
    if (!values.length) {
      menu.classList.remove("open");
      return;
    }
    values.forEach((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = value;
      button.addEventListener("mousedown", (event) => {
        event.preventDefault();
        input.value = value;
        menu.classList.remove("open");
        onPick(value);
      });
      menu.append(button);
    });
    const rect = input.getBoundingClientRect();
    const estimatedHeight = Math.min(220, values.length * 38 + 14);
    const openBelow = rect.bottom + estimatedHeight + 8 <= window.innerHeight;
    const left = Math.min(rect.left, window.innerWidth - rect.width - 8);
    const top = openBelow ? rect.bottom + 4 : Math.max(8, rect.top - estimatedHeight - 4);
    menu.style.left = `${Math.max(8, left)}px`;
    menu.style.top = `${top}px`;
    menu.style.width = `${rect.width}px`;
    menu.classList.add("open");
  };

  input.addEventListener("focus", show);
  input.addEventListener("click", show);
  input.addEventListener("input", show);
  input.addEventListener("blur", () => {
    window.setTimeout(() => menu.classList.remove("open"), 120);
  });
}


function renderSelectors() {
  elements.yearSelect.innerHTML = "";
  [...new Set(state.years)].sort((a, b) => a - b).forEach((year) => {
    const option = document.createElement("option");
    option.value = year;
    option.textContent = `${year}年`;
    option.selected = year === state.selectedYear;
    elements.yearSelect.append(option);
  });

  elements.monthSelect.innerHTML = "";
  monthNames.forEach((name, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = name;
    option.selected = index === state.selectedMonth;
    elements.monthSelect.append(option);
  });
  elements.periodModeSelect.value = state.periodMode || "single";
  elements.currentPeriodLabel.textContent = document.body.classList.contains("life-mode")
    ? ""
    : document.body.classList.contains("excluded-mode")
      ? `集計対象: ${state.selectedYear}年1月〜${monthNames[state.selectedMonth]}（月別は年間表示）`
    : state.periodMode === "cumulative"
      ? `表示期間: ${periodCaption()} の累計`
      : `表示期間: ${periodCaption()} 単月`;
  if (elements.actualPeriodNote) {
    elements.actualPeriodNote.textContent = state.activeActualScope === "annual"
      ? `${state.selectedYear}年の年間予算を月別に入力できます。濃い列が現在の選択月です。上の「全体=予算」と追加行は選択月が対象です。`
      : `入力対象: ${state.selectedYear}年${monthNames[state.selectedMonth]} の実績`;
  }
}

function fillSelect(select, values, selected) {
  select.innerHTML = "";
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = typeLabels[value] || value;
    option.selected = value === selected;
    select.append(option);
  });
}

function activeMaster(scope) {
  return getEffectiveRules(scope, state.selectedYear, state.selectedMonth);
}

function renderActualEntryTable() {
  const template = document.querySelector("#actual-entry-template");
  const scope = state.activeActualScope || "monthly";
  const annualScope = scope === "annual";
  elements.annualActualMatrix.hidden = !annualScope;
  if (annualScope) renderAnnualActualMatrix();
  const sourceItems = scope === "monthly"
    ? summarizeMonth(state.selectedYear, state.selectedMonth).items
    : scope === "annual"
      ? summarizeAnnualEntries(state.selectedYear, state.selectedMonth).filter((item) => item.userAdded)
      : summarizeScopedEntries("excluded", state.selectedYear, state.selectedMonth);
  const entries = applySort("actual", prioritizeActualRows(sourceItems.map((item) => ({ ...item, scope }))));
  elements.actualStandardWrap.hidden = annualScope && entries.length === 0;
  elements.annualCustomNote.hidden = !annualScope || entries.length === 0;
  elements.actualEntryTable.innerHTML = "";

  entries.forEach((item) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.entryId = item.entryId;
    row.dataset.actualKey = `${item.scope}:${item.entryId}`;
    row.querySelector(".actual-check").checked = Boolean(item.entrySelected);
    row.querySelector(".actual-check").disabled = !item.userAdded;

    const rules = activeMaster(item.scope);
    const types = ["income", "expense", "savings"];
    const categories = [...new Set(rules.filter((rule) => rule.type === item.type).map((rule) => rule.category))];
    const itemRules = rules.filter((rule) => rule.type === item.type && rule.category === item.category);

    const typeControl = row.querySelector(".type-select");
    const categoryControl = row.querySelector(".category-select");
    const itemControl = row.querySelector(".item-select");
    fillSelect(typeControl, types, item.type);

    if (item.userAdded) {
      const categoryInput = document.createElement("input");
      categoryInput.className = "cell-input text-input category-text";
      categoryInput.type = "text";
      categoryInput.lang = "ja";
      categoryInput.value = item.category;
      categoryControl.replaceWith(categoryInput);

      const itemInput = document.createElement("input");
      itemInput.className = "cell-input text-input item-text";
      itemInput.type = "text";
      itemInput.lang = "ja";
      itemInput.value = item.name;
      itemControl.replaceWith(itemInput);
    } else {
      fillSelect(categoryControl, categories, item.category);
      fillSelect(itemControl, itemRules.map((rule) => rule.itemId), item.itemId);
      labelItemOptions(itemControl, itemRules);
      typeControl.disabled = true;
      categoryControl.disabled = true;
      itemControl.disabled = true;
    }

    row.querySelector(".budget-label").textContent = yen.format(item.budget);
    row.querySelector(".actual-input").value = formatInputNumber(item.actual);
    attachNumberInput(row.querySelector(".actual-input"));
    setMoneyCell(row.querySelector(".diff-cell"), actualDiffAmount(item));

    row.querySelector(".actual-check").addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { selected: event.target.checked }, false));
    if (item.userAdded) {
      row.querySelector(".type-select").addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { customType: normalizeType(event.target.value) }));
      row.querySelector(".category-text").addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { customCategory: event.target.value }));
      row.querySelector(".item-text").addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { customName: event.target.value }));
    } else {
      row.querySelector(".type-select").addEventListener("change", (event) => changeEntrySelection(item.scope, item.entryId, { type: event.target.value }));
      row.querySelector(".category-select").addEventListener("change", (event) => changeEntrySelection(item.scope, item.entryId, { type: item.type, category: event.target.value }));
      row.querySelector(".item-select").addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { itemId: event.target.value }));
    }
    row.querySelector(".actual-input").addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { actual: parseNumberInput(event.target.value) }));
    row.querySelector(".match-row").addEventListener("click", () => matchSingleActualToBudget(item.scope, item.entryId));
    row.querySelector(".memo-row").classList.toggle("active-memo", item.noteOpen || Boolean(item.note));
    row.querySelector(".memo-row").title = item.note ? item.note : "メモを書く";
    row.querySelector(".memo-row").addEventListener("click", () => toggleActualMemo(item.scope, item.entryId));
    row.querySelector(".remove-row").disabled = !item.userAdded;
    row.querySelector(".remove-row").classList.toggle("disabled-button", !item.userAdded);
    row.querySelector(".remove-row").title = item.userAdded ? "追加した行を削除" : "予算から自動表示された行は削除できません";
    row.querySelector(".remove-row").addEventListener("click", () => {
      if (item.userAdded) removeEntry(item.scope, item.entryId);
    });
    attachDrag(row, "actual");
    elements.actualEntryTable.append(row);

    if (item.noteOpen) {
      const memoRow = document.createElement("tr");
      memoRow.className = "memo-editor-row";
      memoRow.innerHTML = `
        <td colspan="9">
          <div class="memo-editor">
            <label>メモ</label>
            <textarea class="cell-input memo-input" rows="2" placeholder="この実績の補足を書けます"></textarea>
          </div>
        </td>
      `;
      const memoInput = memoRow.querySelector(".memo-input");
      memoInput.value = item.note || "";
      memoInput.addEventListener("change", (event) => updateEntry(item.scope, item.entryId, { note: event.target.value }, false));
      elements.actualEntryTable.append(memoRow);
    }
  });

  const selectableEntries = entries.filter((entry) => entry.userAdded);
  elements.selectAllActual.checked = selectableEntries.length > 0 && selectableEntries.every((entry) => entry.entrySelected);
  elements.selectAllActual.disabled = !selectableEntries.length;
  appendTotalRow(elements.actualEntryTable, ["", "", "", "", "合計", sumSignedRows(entries, "budget"), sumSignedRows(entries, "actual"), sumRows(entries, null, actualDiffAmount), ""]);
}

function renderAnnualActualMatrix() {
  const year = state.selectedYear;
  const rulesByItem = new Map();
  monthNames.forEach((_, monthIndex) => {
    getEffectiveRules("annual", year, monthIndex).forEach((rule) => rulesByItem.set(rule.itemId, rule));
  });
  const rules = [...rulesByItem.values()].filter(isCalculatedType).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  elements.annualMatrixHeading.replaceChildren();
  ["区分", "カテゴリ", "項目", "年間予算", ...monthNames, "選択月まで", "年間合計", "残り"].forEach((label, index) => {
    const cell = document.createElement("th");
    cell.textContent = label;
    if (index === state.selectedMonth + 4) cell.classList.add("selected-month-column");
    elements.annualMatrixHeading.append(cell);
  });
  elements.annualMatrixBody.replaceChildren();
  if (!rules.length) {
    const row = elements.annualMatrixBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 19;
    cell.className = "empty-state";
    cell.textContent = "年間予算の項目がありません。予算入力で追加できます。";
    return;
  }
  const monthTotals = Array(12).fill(0);
  let budgetTotal = 0;
  let throughTotal = 0;
  let yearTotal = 0;
  let spendingLeft = 0;
  rules.forEach((rule) => {
    const row = elements.annualMatrixBody.insertRow();
    const budget = Number(rule.budget || 0);
    const amounts = monthNames.map((_, monthIndex) => {
      const entries = state.annualEntries[monthKey(year, monthIndex)] || [];
      return entries.filter((entry) => !entry.deleted && entry.itemId === rule.itemId)
        .reduce((sum, entry) => sum + Number(entry.actual || 0), 0);
    });
    const through = amounts.slice(0, state.selectedMonth + 1).reduce((sum, amount) => sum + amount, 0);
    const total = amounts.reduce((sum, amount) => sum + amount, 0);
    budgetTotal += signedAmount(rule, "budget");
    throughTotal += typeSign(rule.type) * through;
    yearTotal += typeSign(rule.type) * total;
    spendingLeft += -typeSign(rule.type) * (budget - through);
    [typeLabels[rule.type], rule.category, rule.name, yen.format(budget)].forEach((value) => {
      const cell = row.insertCell();
      cell.textContent = value;
    });
    amounts.forEach((amount, monthIndex) => {
      monthTotals[monthIndex] += typeSign(rule.type) * amount;
      const cell = row.insertCell();
      if (monthIndex === state.selectedMonth) cell.classList.add("selected-month-column");
      const input = document.createElement("input");
      input.className = "cell-input number-input matrix-input";
      input.type = "text";
      input.inputMode = "numeric";
      input.value = formatInputNumber(amount);
      input.setAttribute("aria-label", `${rule.name} ${monthNames[monthIndex]}の実績`);
      attachNumberInput(input);
      input.addEventListener("change", () => updateAnnualMatrixActual(year, monthIndex, rule.itemId, parseNumberInput(input.value)));
      cell.append(input);
    });
    [through, total, budget - through].forEach((value) => {
      const cell = row.insertCell();
      cell.textContent = yen.format(value);
      cell.classList.add("matrix-summary-cell");
      if (value < 0) cell.classList.add("negative");
    });
  });
  const totalRow = elements.annualMatrixBody.insertRow();
  totalRow.className = "total-row";
  ["収支合計", "", "", budgetTotal, ...monthTotals, throughTotal, yearTotal, spendingLeft].forEach((value, index) => {
    const cell = totalRow.insertCell();
    cell.textContent = typeof value === "number" ? yen.format(value) : value;
    if (index === state.selectedMonth + 4) cell.classList.add("selected-month-column");
    if (index === 18) {
      cell.classList.add("spending-left-total", value < 0 ? "negative" : "positive");
      cell.title = value < 0 ? "年間予算を超過しています" : "あと支出できる額";
    }
  });
}

function updateAnnualMatrixActual(year, monthIndex, itemId, actual) {
  const key = monthKey(year, monthIndex);
  ensureEntries("annual", year, monthIndex);
  const entries = state.annualEntries[key];
  let entry = entries.find((item) => item.itemId === itemId && !item.deleted);
  if (!entry) {
    entry = { id: makeId(), itemId, actual: 0, order: entries.length };
    entries.push(entry);
  }
  entry.actual = actual;
  render();
}

function prioritizeActualRows(rows) {
  if (state.sortState.actual) return rows;
  return rows.slice().sort((a, b) => {
    const aHasActual = Number(a.actual || 0) !== 0 ? 0 : 1;
    const bHasActual = Number(b.actual || 0) !== 0 ? 0 : 1;
    if (aHasActual !== bHasActual) return aHasActual - bHasActual;
    if (a.type !== b.type) return typeOrder(a.type) - typeOrder(b.type);
    return (a.entryOrder ?? a.order ?? 0) - (b.entryOrder ?? b.order ?? 0);
  });
}

function renderMonthlyAnalysisTable() {
  const summary = selectedMonthlySummary();
  const entries = applySort("monthly", summary.items);
  elements.monthlyAnalysisTable.innerHTML = "";

  entries.forEach((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${typeLabels[item.type]}</td>
      <td>${item.category}</td>
      <td>${item.name}</td>
      <td>${yen.format(item.budget)}</td>
      <td>${yen.format(item.actual)}</td>
      <td class="diff-cell"></td>
    `;
    setMoneyCell(row.querySelector(".diff-cell"), diffAmount(item));
    elements.monthlyAnalysisTable.append(row);
  });
  appendTotalRow(elements.monthlyAnalysisTable, ["合計", "", "", sumSignedRows(entries, "budget"), sumSignedRows(entries, "actual"), sumRows(entries, null, diffAmount)]);
}

function labelItemOptions(select, rules) {
  [...select.options].forEach((option) => {
    const rule = rules.find((item) => item.itemId === option.value);
    if (rule) option.textContent = rule.name;
  });
}

function renderAnnualAnalysisTable() {
  document.querySelector("#annual-analysis-actual-heading").textContent = state.periodMode === "cumulative" ? "選択月までの実績" : "年間実績";
  const entries = applySort("annual", summarizeAnnualEntries(state.selectedYear, state.selectedMonth));
  elements.annualAnalysisTable.innerHTML = "";

  entries.forEach((item) => {
    const row = document.createElement("tr");
    const left = Number(item.budget || 0) - Number(item.annualActual || 0);
    row.innerHTML = `
      <td>${item.category}</td>
      <td>${item.name}</td>
      <td>${yen.format(item.budget)}</td>
      <td>${yen.format(item.actual)}</td>
      <td>${yen.format(item.annualActual)}</td>
      <td class="annual-left-cell"></td>
    `;
    if (isOutflowType(item.type)) setMoneyCell(row.querySelector(".annual-left-cell"), left);
    else row.querySelector(".annual-left-cell").textContent = "—";
    elements.annualAnalysisTable.append(row);
  });
  appendTotalRow(elements.annualAnalysisTable, ["合計", "", sumSignedRows(entries, "budget"), sumSignedRows(entries, "actual"), sumSignedRows(entries, "annualActual"), entries.filter((item) => isOutflowType(item.type)).reduce((sum, item) => sum + Number(item.budget || 0) - Number(item.annualActual || 0), 0)]);
}

function changeEntrySelection(scope, entryId, selection) {
  const rules = activeMaster(scope);
  const candidates = rules.filter((rule) => {
    if (selection.type && rule.type !== selection.type) return false;
    if (selection.category && rule.category !== selection.category) return false;
    return true;
  });
  if (candidates[0]) updateEntry(scope, entryId, { itemId: candidates[0].itemId });
}

function changeActualScope(currentScope, entryId, nextScope) {
  if (currentScope === nextScope) return;
  const key = monthKey(state.selectedYear, state.selectedMonth);
  const currentStorage = entryStorage(currentScope);
  const nextStorage = entryStorage(nextScope);
  const currentEntries = currentStorage[key] || [];
  const currentEntry = currentEntries.find((entry) => entry.id === entryId);
  const nextRule = activeMaster(nextScope)[0];
  if (!currentEntry || !nextRule) return;
  currentStorage[key] = currentEntries.filter((entry) => entry.id !== entryId);
  if (!nextStorage[key]) nextStorage[key] = [];
  nextStorage[key].push({
    id: makeId(),
    itemId: nextRule.itemId,
    actual: Number(currentEntry.actual || 0),
    order: nextStorage[key].length + 100,
  });
  render();
}

function updateEntry(scope, entryId, patch, shouldRender = true) {
  const entries = entryStorage(scope)[monthKey(state.selectedYear, state.selectedMonth)];
  const entry = entries?.find((item) => item.id === entryId);
  if (!entry) return;
  Object.assign(entry, patch);
  if (shouldRender) render();
  else saveState();
}

function removeEntry(scope, entryId) {
  const key = monthKey(state.selectedYear, state.selectedMonth);
  const storage = entryStorage(scope);
  const entry = (storage[key] || []).find((item) => item.id === entryId);
  if (entry) entry.deleted = true;
  render();
}

function addEntry(scope) {
  const key = monthKey(state.selectedYear, state.selectedMonth);
  const storage = entryStorage(scope);
  if (!storage[key]) storage[key] = [];
  storage[key].push({
    id: makeId(),
    itemId: makeId(),
    actual: 0,
    order: nextEntryOrder(scope),
    userAdded: true,
    customType: "expense",
    customCategory: "",
    customName: "",
    customBudget: 0,
  });
  state.sortState.actual = null;
  render();
}

function addActualEntry() {
  addEntry(state.activeActualScope || "monthly");
}

function visibleActualEntries(scope = state.activeActualScope || "monthly") {
  ensureEntries(scope, state.selectedYear, state.selectedMonth);
  return entryStorage(scope)[monthKey(state.selectedYear, state.selectedMonth)] || [];
}

function matchActualToBudget() {
  const scope = state.activeActualScope || "monthly";
  visibleActualEntries(scope).forEach((entry) => {
    if (entry.deleted) return;
    setEntryActualToBudget(scope, entry);
  });
  render();
}

function matchSingleActualToBudget(scope, entryId) {
  const entry = visibleActualEntries(scope).find((item) => item.id === entryId);
  if (!entry || entry.deleted) return;
  setEntryActualToBudget(scope, entry);
  render();
}

function toggleActualMemo(scope, entryId) {
  const entry = visibleActualEntries(scope).find((item) => item.id === entryId);
  if (!entry || entry.deleted) return;
  entry.noteOpen = !entry.noteOpen;
  render();
}

function setEntryActualToBudget(scope, entry) {
  const rule = getEntryRule(scope, entry, state.selectedYear, state.selectedMonth);
  if (!rule) return;
  if (scope === "annual") {
    const annualActual = getAnnualActualForYear(state.selectedYear, rule.itemId);
    entry.actual = Math.max(0, Number(entry.actual || 0) + Number(rule.budget || 0) - annualActual);
  } else {
    entry.actual = Number(rule.budget || 0);
  }
}

function deleteSelectedActualEntries() {
  const entries = visibleActualEntries();
  entries.forEach((entry) => {
    if (entry.selected && entry.userAdded) {
      entry.deleted = true;
      entry.selected = false;
    }
  });
  render();
}

function renderBudgetRuleTable() {
  const template = document.querySelector("#budget-rule-row-template");
  const rules = applySort("budget", getVisibleBudgetRules());
  elements.budgetRuleTable.innerHTML = "";

  rules.forEach((rule) => {
    const index = state.budgetRules.findIndex((item) => item.id === rule.id);
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.ruleId = rule.id;
    row.querySelector(".budget-check").checked = Boolean(rule.selected);
    row.querySelector(".type-input").value = rule.type;
    row.querySelector(".category-input").value = rule.category;
    row.querySelector(".name-input").value = rule.name;
    const annualTimingInput = row.querySelector(".annual-timing-input");
    annualTimingInput.innerHTML = rule.scope === "annual"
      ? `<option value="yearRound"${normalizeAnnualTiming(rule.annualTiming) === "yearRound" ? " selected" : ""}>年中</option><option value="scheduled"${normalizeAnnualTiming(rule.annualTiming) === "scheduled" ? " selected" : ""}>指定月</option>`
      : `<option value="">-</option>`;
    annualTimingInput.disabled = rule.scope !== "annual";
    const scheduledMonthInput = row.querySelector(".scheduled-month-input");
    scheduledMonthInput.innerHTML = rule.scope === "annual" && normalizeAnnualTiming(rule.annualTiming) === "scheduled"
      ? monthNames.map((monthName, monthIndex) => `<option value="${monthIndex}"${normalizeScheduledMonth(rule.scheduledMonth) === monthIndex ? " selected" : ""}>${monthName}</option>`).join("")
      : `<option value="">-</option>`;
    scheduledMonthInput.disabled = rule.scope !== "annual" || normalizeAnnualTiming(rule.annualTiming) !== "scheduled";
    const endModeInput = row.querySelector(".end-mode-input");
    endModeInput.value = normalizeEndMode(rule.endMode);
    const endDateInput = row.querySelector(".end-date-input");
    endDateInput.value = normalizeEndMode(rule.endMode) === "month"
      ? `${normalizeRuleEndYear(rule.endYear, rule.startYear)}-${String(normalizeEndMonth(rule.endMonth) + 1).padStart(2, "0")}`
      : "";
    endDateInput.disabled = normalizeEndMode(rule.endMode) !== "month";
    row.querySelector(".budget-input").value = formatInputNumber(rule.budget);
    attachNumberInput(row.querySelector(".budget-input"));
    row.querySelector(".category-input").disabled = !rule.scope || !rule.type;
    row.querySelector(".name-input").disabled = !rule.scope || !rule.type || !rule.category;
    row.querySelector(".budget-input").disabled = !rule.scope || !rule.type || !rule.category || !rule.name;
    attachSuggestions(row.querySelector(".category-input"), () => categoryCandidates(rule.scope, rule.type), (value) => updateBudgetRule(index, { category: value }));
    attachSuggestions(row.querySelector(".name-input"), () => nameCandidates(rule.scope, rule.type, rule.category), (value) => updateBudgetRule(index, { name: value }));

    row.querySelector(".budget-check").addEventListener("change", (event) => updateBudgetRule(index, { selected: event.target.checked }));
    row.querySelector(".type-input").addEventListener("change", (event) => updateBudgetRule(index, { type: normalizeType(event.target.value) }));
    row.querySelector(".category-input").addEventListener("change", (event) => updateBudgetRule(index, { category: event.target.value }));
    row.querySelector(".name-input").addEventListener("change", (event) => updateBudgetRule(index, { name: event.target.value }));
    row.querySelector(".annual-timing-input").addEventListener("change", (event) => updateBudgetRule(index, { annualTiming: normalizeAnnualTiming(event.target.value) }));
    row.querySelector(".scheduled-month-input").addEventListener("change", (event) => updateBudgetRule(index, { scheduledMonth: normalizeScheduledMonth(event.target.value) }));
    endModeInput.addEventListener("change", (event) => updateBudgetRule(index, { endMode: normalizeEndMode(event.target.value) }));
    endDateInput.addEventListener("change", (event) => {
      if (!event.target.value) return;
      const [year, month] = event.target.value.split("-").map(Number);
      updateBudgetRule(index, {
        endMode: "month",
        endYear: normalizeRuleEndYear(year, rule.startYear),
        endMonth: normalizeEndMonth(month - 1),
      });
    });
    row.querySelector(".budget-input").addEventListener("change", (event) => updateBudgetRule(index, { budget: parseNumberInput(event.target.value) }));
    row.querySelector(".insert-row").addEventListener("click", () => insertBudgetRuleAfter(index));
    row.querySelector(".remove-row").addEventListener("click", () => removeBudgetRule(index));
    attachDrag(row, "budget");
    elements.budgetRuleTable.append(row);
  });

  const visible = getVisibleBudgetRules();
  elements.selectAllBudget.checked = visible.length > 0 && visible.every((rule) => rule.selected);
  appendTotalRow(elements.budgetRuleTable, ["", "", "", "", "", "", "", "", "合計", sumSignedRows(rules, "budget"), ""]);
}

function getVisibleBudgetRules() {
  ensureBudgetScopeHasAtLeastOneRule(state.activeBudgetScope || "monthly");
  const ids = new Set(getEffectiveRules(state.activeBudgetScope || "monthly", state.selectedYear, state.selectedMonth).map((rule) => rule.id));
  return state.budgetRules.filter((rule) => ids.has(rule.id));
}

function ensureBudgetScopeHasAtLeastOneRule(scope) {
  const visible = getEffectiveRules(scope, state.selectedYear, state.selectedMonth);
  if (visible.length) return;
  state.budgetRules.push(createBlankBudgetRule(nextOrderForScope(scope), scope));
}

function updateBudgetRule(index, patch) {
  Object.assign(state.budgetRules[index], patch);
  render();
}

function createBlankBudgetRule(order = state.budgetRules.length, scope = state.activeBudgetScope || "monthly") {
  return {
    id: makeId(),
    itemId: makeId(),
    scope,
    type: "expense",
    category: "",
    name: "",
    startYear: state.selectedYear,
    startMonth: state.selectedMonth,
    annualTiming: "yearRound",
    scheduledMonth: state.selectedMonth,
    endMode: "none",
    endYear: state.selectedYear,
    endMonth: 11,
    budget: 0,
    order,
    selected: false,
  };
}

function nextOrderForScope(scope) {
  const scoped = state.budgetRules.filter((rule) => rule.scope === scope);
  if (!scoped.length) return state.budgetRules.length;
  return Math.max(...scoped.map((rule) => Number(rule.order || 0))) + 1;
}

function nextEntryOrder(scope) {
  const key = monthKey(state.selectedYear, state.selectedMonth);
  const entries = entryStorage(scope)[key] || [];
  if (!entries.length) return 100;
  return Math.max(...entries.map((entry) => Number(entry.order || 0))) + 1;
}

function insertBudgetRuleAfter(index) {
  const source = state.budgetRules[index];
  const insertAt = index + 1;
  state.budgetRules.splice(insertAt, 0, createBlankBudgetRule((source?.order ?? index) + 0.5));
  state.budgetRules.forEach((rule, ruleIndex) => {
    rule.order = ruleIndex;
  });
  render();
}

function normalizeScope(value) {
  return labelToScope[value] || value || "monthly";
}

function normalizeType(value) {
  return labelToType[value] || value || "expense";
}

function rewriteBudgetFromSelectedMonth() {
  const ok = confirm(`${state.selectedYear}年${monthNames[state.selectedMonth]}から新しい予算に洗い替えますか？ 今使っている予算をコピーして編集開始します。`);
  if (!ok) return;
  const visible = [
    ...getEffectiveRules("monthly", state.selectedYear, state.selectedMonth),
    ...getEffectiveRules("annual", state.selectedYear, state.selectedMonth),
    ...getEffectiveRules("excluded", state.selectedYear, state.selectedMonth),
  ];
  visible.forEach((rule, index) => {
    state.budgetRules.push({
      ...rule,
      id: makeId(),
      startYear: state.selectedYear,
      startMonth: state.selectedMonth,
      order: index,
      selected: false,
    });
  });
  render();
}

function removeBudgetRule(index) {
  const ok = confirm(`この予算を${state.selectedYear}年${monthNames[state.selectedMonth]}からリスト外にしますか？ 過去月の予算は保持されます。`);
  if (!ok) return;
  logicallyDeleteBudgetRule(state.budgetRules[index]);
  render();
}

function deleteSelectedBudgetRules() {
  const selected = state.budgetRules.filter((rule) => rule.selected);
  if (!selected.length) return;
  const ok = confirm(`選択した${selected.length}件の予算を${state.selectedYear}年${monthNames[state.selectedMonth]}からリスト外にしますか？`);
  if (!ok) return;
  selected.forEach(logicallyDeleteBudgetRule);
  render();
}

function logicallyDeleteBudgetRule(rule) {
  const targetStart = selectedPeriodValue();
  const currentStart = ruleStartValue(rule);
  if (currentStart === targetStart) {
    rule.deleted = true;
    rule.selected = false;
    return;
  }
  state.budgetRules.push({
    ...rule,
    id: makeId(),
    startYear: state.selectedYear,
    startMonth: state.selectedMonth,
    budget: 0,
    deleted: true,
    selected: false,
  });
  rule.selected = false;
}

function renderDashboard() {
  const monthSummary = selectedPeriodSummary();
  const yearSummary = summarizeYear(state.selectedYear);
  elements.metricMonthBalance.textContent = yen.format(monthSummary.actualBalance);
  elements.metricMonthBalance.className = monthSummary.actualBalance >= 0 ? "positive" : "negative";
  elements.metricMonthCaption.textContent = `${periodCaption()}の実績ベース`;
  elements.metricYearBalance.textContent = yen.format(yearSummary.yearActualBalance);
  elements.metricYearBalance.className = yearSummary.yearActualBalance >= 0 ? "positive" : "negative";
  elements.metricAnnualLeft.textContent = yen.format(yearSummary.annualLeft);
  elements.metricAnnualLeft.className = yearSummary.annualLeft >= 0 ? "positive" : "negative";
  elements.metricAnnualCaption.textContent = `${yen.format(yearSummary.annualBudget)}の年間予算に対して`;
  elements.metricScore.textContent = rewardRankLabel(rewardEvaluation("monthly").rank);

  elements.dashboardBreakdown.innerHTML = "";
  [
    ["月次の収入", monthSummary.monthlyIncomeActual],
    ["年間予算の収入（ボーナス等）", monthSummary.annualIncomeActual],
    ["月次の支出・貯蓄", -monthSummary.monthlyExpenseActual || 0],
    ["年間予算の支出・貯蓄", -monthSummary.annualExpenseActual || 0],
    ["収支", monthSummary.actualBalance],
  ].forEach(([label, value]) => elements.dashboardBreakdown.append(createLineItem(label, yen.format(value), value >= 0)));

  elements.annualCategoryBars.innerHTML = "";
  renderProgressSections(elements.annualCategoryBars, yearSummary.categories.filter(isCalculatedType), "category", "budget", "actual");

  renderMonthlyProgress();
  renderYearFlow();
}

function yearFlowRows(year, endMonthIndex, mode) {
  let cumulative = 0;
  return monthNames.map((_, monthIndex) => {
    if (monthIndex > endMonthIndex) return null;
    const monthly = summarizeMonth(year, monthIndex);
    const annual = summarizeScopedEntries("annual", year, monthIndex).filter(isCalculatedType);
    const annualExpenseBudget = getEffectiveRules("annual", year, monthIndex)
      .filter((rule) => isOutflowType(rule.type))
      .reduce((sum, rule) => {
        const budget = Number(rule.budget || 0);
        if (normalizeAnnualTiming(rule.annualTiming) === "scheduled") {
          return sum + (normalizeScheduledMonth(rule.scheduledMonth) === monthIndex ? budget : 0);
        }
        return sum + Math.round(budget * (monthIndex + 1) / 12) - Math.round(budget * monthIndex / 12);
      }, 0);
    const budget = monthly.expenseBudget + annualExpenseBudget;
    const expense = monthly.expenseActual + annual.filter((item) => isOutflowType(item.type)).reduce((sum, item) => sum + item.actual, 0);
    const income = monthly.incomeActual + sumByType(annual, "income", "actual");
    const value = mode === "balance" ? income - expense : budget - expense;
    cumulative += value;
    return { monthIndex, budget, expense, income, value, cumulative };
  });
}

function renderYearFlow() {
  const mode = state.yearFlowMode === "balance" ? "balance" : "budget";
  const rows = yearFlowRows(state.selectedYear, state.selectedMonth, mode);
  const visibleRows = rows.filter(Boolean);
  const current = visibleRows[visibleRows.length - 1];
  const query = (id) => document.querySelector(`#year-flow-${id}`);
  const signedYen = (value) => `${value > 0 ? "+" : ""}${yen.format(value)}`;
  const modeLabel = mode === "balance" ? "実際の収支" : "支出予算との差";
  document.querySelectorAll("[data-year-flow]").forEach((button) => {
    const active = button.dataset.yearFlow === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  query("caption").textContent = `${state.selectedYear}年｜棒はその月、折れ線は1月から各月までの累計（同じ金額の軸）`;
  query("formula").textContent = mode === "balance"
    ? "実際の収入 − 実際の支出・貯蓄。プラスは黒字、マイナスは赤字です。"
    : "支出・貯蓄の予算 − 実績。プラスは予算内に収まった金額、マイナスは予算を超えた金額です。";
  query("month-label").textContent = `${monthNames[state.selectedMonth]}の${modeLabel}`;
  query("total-label").textContent = `1月〜${monthNames[state.selectedMonth]}の累計`;
  [["month-value", current.value], ["total-value", current.cumulative]].forEach(([id, value]) => {
    query(id).textContent = signedYen(value);
    query(id).className = value < 0 ? "negative" : "positive";
  });

  const width = 1080, height = 390;
  const left = 100, right = 24, top = 38, bottom = 52;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const values = visibleRows.flatMap((row) => [row.value, row.cumulative]);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const rawStep = (max - min || 10000) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= rawStep);
  const low = min < 0 ? Math.floor(min / step) * step - step : -step;
  const high = max > 0 ? Math.ceil(max / step) * step + step : step;
  const y = (value) => top + (high - value) / (high - low) * plotHeight;
  const x = (index) => left + (index + 0.5) * plotWidth / 12;
  const axisLabel = (value) => Math.abs(value) >= 10000 ? `${plainNumber.format(value / 10000)}万` : plainNumber.format(value);
  let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="year-flow-svg-title year-flow-svg-desc"><title id="year-flow-svg-title">${state.selectedYear}年の${modeLabel}</title><desc id="year-flow-svg-desc">1月から12月の横軸。棒は各月の金額、折れ線は1月から各月までの累計です。数値は下の表でも確認できます。</desc>`;
  svg += `<text x="${left}" y="18" class="year-flow-axis-label">円</text>`;
  for (let tick = low; tick <= high + step / 2; tick += step) {
    svg += `<line x1="${left}" x2="${width - right}" y1="${y(tick)}" y2="${y(tick)}" class="${tick === 0 ? "year-flow-zero" : "year-flow-grid"}"/><text x="${left - 12}" y="${y(tick) + 4}" text-anchor="end" class="year-flow-axis-label">${axisLabel(tick)}</text>`;
  }
  rows.forEach((row, index) => {
    const center = x(index);
    svg += `<text x="${center}" y="${height - 24}" text-anchor="middle" class="year-flow-axis-label">${monthNames[index]}</text>`;
    if (!row) {
      svg += `<text x="${center}" y="${y(0) - 8}" text-anchor="middle" class="year-flow-future">—</text>`;
      return;
    }
    svg += `<rect x="${center - 17}" y="${Math.min(y(0), y(row.value))}" width="34" height="${Math.max(Math.abs(y(row.value) - y(0)), 1)}" rx="3" class="${row.value < 0 ? "year-flow-negative-bar" : "year-flow-positive-bar"}"><title>${monthNames[index]}：${signedYen(row.value)}</title></rect>`;
  });
  svg += `<polyline points="${visibleRows.map((row) => `${x(row.monthIndex)},${y(row.cumulative)}`).join(" ")}" class="year-flow-cumulative"/>`;
  visibleRows.forEach((row) => {
    svg += `<circle cx="${x(row.monthIndex)}" cy="${y(row.cumulative)}" r="5" class="year-flow-dot"><title>1月〜${monthNames[row.monthIndex]}の累計：${signedYen(row.cumulative)}</title></circle>`;
  });
  visibleRows.forEach((row) => {
    svg += `<text x="${x(row.monthIndex)}" y="${y(row.value) + (row.value < 0 ? 18 : -10)}" text-anchor="middle" class="year-flow-value-label">${row.value > 0 ? "+" : ""}${plainNumber.format(row.value)}</text>`;
  });
  svg += "</svg>";
  query("chart").innerHTML = svg;
  query("table-month").textContent = modeLabel;
  query("table").innerHTML = rows.map((row, index) => row
    ? `<tr><th scope="row">${monthNames[index]}</th><td>${yen.format(row.budget)}</td><td>${yen.format(row.expense)}</td><td>${yen.format(row.income)}</td><td class="${row.value < 0 ? "negative" : "positive"}">${signedYen(row.value)}</td><td class="${row.cumulative < 0 ? "negative" : "positive"}">${signedYen(row.cumulative)}</td></tr>`
    : `<tr><th scope="row">${monthNames[index]}</th><td colspan="5">選択月より後</td></tr>`).join("");
}

function renderMonthlyProgress() {
  elements.monthlyProgressBars.innerHTML = "";
  const axis = state.chartAxis.monthlyProgress || "category";
  const rows = [];
  for (let monthIndex = 0; monthIndex <= state.selectedMonth; monthIndex += 1) {
    summarizeMonth(state.selectedYear, monthIndex).items.forEach((item) => {
      rows.push(item);
    });
  }
  rows.push(...summarizeYear(state.selectedYear).categories);
  rows.push(...annualActualPeriodItems(state.selectedYear, state.selectedMonth).filter((item) => item.userAdded));
  renderProgressSections(elements.monthlyProgressBars, rows.filter(isCalculatedType), axis, "budget", "actual");
}

function rewardPerformance(scope) {
  if (scope === "annual") {
    const summary = summarizeYear(state.selectedYear);
    const budget = summary.monthlyBudgetBalance + summary.annualBudgetBalance;
    const actual = summary.monthlyActualBalance + summary.annualActualBalance;
    return { budget, actual, surplus: actual - budget, label: `${state.selectedYear}年` };
  }
  const summary = summarizeMonth(state.selectedYear, state.selectedMonth);
  return {
    budget: summary.budgetBalance,
    actual: summary.actualBalance,
    surplus: summary.actualBalance - summary.budgetBalance,
    label: `${state.selectedYear}年${monthNames[state.selectedMonth]}`,
  };
}

function rewardRank(scope, surplus) {
  if (surplus < 0) return -1;
  let rank = -1;
  state.rewardSettings[scope].levels.forEach((level, index) => {
    if (surplus >= Number(level.threshold || 0)) rank = index;
  });
  return rank;
}

const rewardLevelLabels = [
  "たいへんよくできました",
  "よくできました",
  "いい調子です",
  "もうひといき",
  "見直してみましょう",
];

function rewardRankLabel(rank) {
  return rank < 0 ? "対象外" : rewardLevelLabels[rank] || rewardLevelLabels[4];
}

function rewardEvaluation(scope) {
  let incomeBudget = 0;
  let incomeActual = 0;
  let expenseBudget = 0;
  let expenseActual = 0;
  if (scope === "annual") {
    const summary = summarizeYear(state.selectedYear);
    summary.monthly.forEach((month) => {
      incomeBudget += month.incomeBudget;
      incomeActual += month.incomeActual;
      expenseBudget += month.expenseBudget;
      expenseActual += month.expenseActual;
    });
    summary.annualRules.filter(isCalculatedType).forEach((rule) => {
      const actual = getAnnualActualForYear(state.selectedYear, rule.itemId);
      if (rule.type === "income") {
        incomeBudget += Number(rule.budget || 0);
        incomeActual += actual;
      } else {
        expenseBudget += Number(rule.budget || 0);
        expenseActual += actual;
      }
    });
  } else {
    const summary = summarizeMonth(state.selectedYear, state.selectedMonth);
    incomeBudget = summary.incomeBudget;
    incomeActual = summary.incomeActual;
    expenseBudget = summary.expenseBudget;
    expenseActual = summary.expenseActual;
  }
  const budgetNet = incomeBudget - expenseBudget;
  const actualNet = incomeActual - expenseActual;
  const incomeShortfall = Math.max(0, incomeBudget - incomeActual);
  const incomeSurplus = state.rewardIncomeMode[scope] === "include"
    ? Math.max(0, incomeActual - incomeBudget)
    : 0;
  const spendingAchievement = expenseBudget - expenseActual;
  const value = spendingAchievement - incomeShortfall + incomeSurplus;
  const eligible = budgetNet >= 0;
  const levels = state.rewardSettings[scope].levels;
  const matchedRank = levels.findIndex((level) => value >= Number(level.threshold || 0));
  const rank = eligible ? (matchedRank >= 0 ? matchedRank : levels.length - 1) : -1;
  return {
    budgetNet,
    actualNet,
    value,
    rank,
    eligible,
    label: scope === "annual" ? `${state.selectedYear}年` : `${state.selectedYear}年${monthNames[state.selectedMonth]}`,
  };
}

function renderRewards() {
  if (!elements.rewardStatus || !elements.rewardLevels) return;
  const scopes = ["monthly", "annual"];
  const evaluations = Object.fromEntries(scopes.map((scope) => [scope, rewardEvaluation(scope)]));
  const monthlyStart = document.querySelector("#monthly-reward-start");
  const annualStart = document.querySelector("#annual-reward-start");
  if (monthlyStart) monthlyStart.disabled = !evaluations.monthly.eligible || rewardRouletteRuntime.monthly.running;
  if (annualStart) annualStart.disabled = !evaluations.annual.eligible || rewardRouletteRuntime.annual.running;
  elements.rewardStatus.innerHTML = scopes.map((scope) => {
    const performance = evaluations[scope];
    const rank = performance.rank;
    const tone = rank < 0 ? "danger" : rank <= 2 ? "good" : "danger";
    return `<article class="reward-status-card ${tone}">
      <div><span>${scope === "monthly" ? "今月" : "今年"}</span><strong>${rewardRankLabel(rank)}</strong></div>
      <p>${performance.label}</p><b>${yen.format(performance.value)}</b>
      <small>${performance.eligible ? "判定用の実質達成額" : "予算が赤字のため判定対象外"}</small>
    </article>`;
  }).join("");

  document.querySelectorAll("[data-reward-scope]").forEach((button) => {
    button.classList.toggle("active", button.dataset.rewardScope === state.rewardScope);
  });
  elements.rewardSettingsCaption.textContent = state.rewardScope === "monthly"
    ? "選択中の月の収支で判定します。"
    : "選択中の年の年間収支で判定します。";

  if (elements.rewardIncomeMode) {
    elements.rewardIncomeMode.value = state.rewardIncomeMode[state.rewardScope];
    elements.rewardIncomeMode.disabled = !evaluations[state.rewardScope].eligible;
  }
  if (!evaluations[state.rewardScope].eligible) {
    elements.rewardSettingsCaption.textContent = "予算支出が予算収入を上回っているため、ご褒美を設定できません。まず予算を見直してください。";
  }
  const levels = state.rewardSettings[state.rewardScope].levels;
  elements.rewardLevels.innerHTML = levels.map((level, levelIndex) => `
    <article class="reward-level-card">
      <div class="reward-level-heading">
        <h4>${rewardLevelLabels[levelIndex]}</h4>
        <label>余剰額 <input class="cell-input number-input reward-threshold" data-level="${levelIndex}" type="text" inputmode="numeric" value="${escapeAttribute(formatInputNumber(level.threshold))}" /> 円以上</label>
      </div>
      <div class="reward-options">
        ${level.rewards.map((reward, rewardIndex) => `<div class="reward-option-row">
          <input class="cell-input text-input reward-option" data-level="${levelIndex}" data-reward="${rewardIndex}" type="text" lang="ja" value="${escapeAttribute(reward)}" placeholder="ご褒美を入力" />
          <button class="icon-button remove-reward-option" data-level="${levelIndex}" data-reward="${rewardIndex}" type="button" aria-label="ご褒美を削除">x</button>
        </div>`).join("")}
      </div>
      <button class="ghost-button compact-command add-reward-option" data-level="${levelIndex}" type="button">候補を追加</button>
    </article>`).join("");

  elements.rewardLevels.querySelectorAll(".reward-threshold").forEach((input) => {
    attachNumberInput(input);
    input.addEventListener("change", (event) => {
      const level = Number(event.target.dataset.level);
      state.rewardSettings[state.rewardScope].levels[level].threshold = parseNumberInput(event.target.value);
      render();
    });
  });
  elements.rewardLevels.querySelectorAll(".reward-option").forEach((input) => {
    input.addEventListener("change", (event) => {
      const level = Number(event.target.dataset.level);
      const reward = Number(event.target.dataset.reward);
      state.rewardSettings[state.rewardScope].levels[level].rewards[reward] = event.target.value;
      render();
    });
  });
  elements.rewardLevels.querySelectorAll(".add-reward-option").forEach((button) => {
    button.addEventListener("click", () => {
      if (Number(button.dataset.level) > 2) return;
      state.rewardSettings[state.rewardScope].levels[Number(button.dataset.level)].rewards.push("");
      render();
    });
  });
  elements.rewardLevels.querySelectorAll(".remove-reward-option").forEach((button) => {
    button.addEventListener("click", () => {
      const level = Number(button.dataset.level);
      const reward = Number(button.dataset.reward);
      const rewards = state.rewardSettings[state.rewardScope].levels[level].rewards;
      if (rewards.length > 1) rewards.splice(reward, 1);
      render();
    });
  });
  if (!evaluations[state.rewardScope].eligible) {
    elements.rewardLevels.querySelectorAll("input, button").forEach((control) => { control.disabled = true; });
  }

  if (state.rewardLastResult) {
    const result = state.rewardLastResult;
    elements.rewardLastResult.textContent = `前回の抽選：${result.label} / ${result.reward}（${result.surplusText}）`;
  } else {
    elements.rewardLastResult.textContent = "まだ抽選していません。";
  }
}

function rewardCandidates(scope) {
  const evaluation = rewardEvaluation(scope);
  if (!evaluation.eligible || evaluation.rank < 0 || evaluation.rank > 2) return { evaluation, candidates: [] };
  const candidates = state.rewardSettings[scope].levels[evaluation.rank].rewards.filter((reward) => reward.trim());
  return { evaluation, candidates };
}

function updateRewardModal(scope) {
  const runtime = rewardRouletteRuntime[scope];
  const modal = document.querySelector("#reward-modal");
  const wheel = document.querySelector("#reward-wheel");
  const title = document.querySelector("#reward-modal-title");
  const message = document.querySelector("#reward-modal-message");
  const stop = document.querySelector("#reward-modal-stop");
  const result = document.querySelector("#reward-modal-result");
  const resultText = document.querySelector("#reward-modal-result-text");
  const resultDetail = document.querySelector("#reward-modal-result-detail");
  if (!modal || !wheel) return;
  const segmentAngle = 360 / Math.max(runtime.candidates.length, 1);
  wheel.style.transition = runtime.stopping
    ? "transform 4.8s cubic-bezier(0.12, 0.72, 0.18, 1)"
    : "transform 90ms linear";
  wheel.style.transform = `rotate(${-runtime.rotation}deg)`;
  wheel.classList.toggle("is-spinning", runtime.running);
  wheel.classList.toggle("is-slowing", runtime.stopping);
  if (stop) stop.disabled = !runtime.running;
  if (runtime.result) {
    title.textContent = "結果が決まりました";
    message.textContent = "お楽しみさまでした。今回のご褒美をどうぞ。";
    result.hidden = false;
    resultText.textContent = runtime.result.reward;
    resultDetail.textContent = `${runtime.result.label} / ${runtime.result.surplusText}`;
  } else {
    title.textContent = runtime.running || runtime.stopping ? "どれになるかな…" : "スタートを押してください";
    message.textContent = runtime.stopping ? "ゆっくり止まっています…" : "候補を順番に表示します。ストップで決定します。";
    result.hidden = true;
  }
}

function renderWheelSegments(scope) {
  const segments = document.querySelector("#reward-wheel-segments");
  const wheel = document.querySelector("#reward-wheel");
  const candidates = rewardRouletteRuntime[scope].candidates;
  if (!segments || !wheel) return;
  const colors = ["#b23d4a", "#24704e", "#8a6d3b", "#b35b22", "#596f9e", "#6f5d8f"];
  const segmentAngle = 360 / Math.max(candidates.length, 1);
  const stops = candidates.map((_, index) => {
    const start = Math.round(index * segmentAngle);
    const end = Math.round((index + 1) * segmentAngle);
    return `${colors[index % colors.length]} ${start}deg ${end}deg`;
  });
  wheel.style.background = `conic-gradient(${stops.join(", ")})`;
  segments.innerHTML = candidates.map((candidate, index) => {
    const angle = Math.round(segmentAngle * (index + 0.5));
    return `<span class="reward-wheel-segment" style="--angle:${angle}deg">${escapeHtml(candidate)}</span>`;
  }).join("");
}

function startRewardRoulette(scope) {
  const { evaluation, candidates } = rewardCandidates(scope);
  if (!evaluation.eligible) {
    alert(`${evaluation.label}は予算が赤字のため、ご褒美ルーレットを利用できません。`);
    return;
  }
  if (evaluation.rank > 2) {
    alert(`${evaluation.label}は「${rewardRankLabel(evaluation.rank)}」です。ご褒美は上位3段階のみです。`);
    return;
  }
  if (!candidates.length) {
    alert(`${rewardRankLabel(evaluation.rank)}のご褒美候補を入力してください。`);
    return;
  }
  const runtime = rewardRouletteRuntime[scope];
  runtime.running = true;
  runtime.stopping = false;
  runtime.result = null;
  runtime.candidates = candidates;
  runtime.index = Math.floor(Math.random() * candidates.length);
  runtime.rotation = (runtime.index + 0.5) * (360 / candidates.length);
  clearTimeout(runtime.timeout);
  runtime.timeout = null;
  const modal = document.querySelector("#reward-modal");
  if (modal) modal.hidden = false;
  renderWheelSegments(scope);
  renderRewards();
  updateRewardModal(scope);
  runtime.timer = setInterval(() => {
    runtime.index = (runtime.index + 1) % runtime.candidates.length;
    runtime.rotation += 360 / runtime.candidates.length;
    updateRewardModal(scope);
  }, 90);
}

function stopRewardRoulette(scope) {
  const runtime = rewardRouletteRuntime[scope];
  if (!runtime.running || runtime.stopping) return;
  clearInterval(runtime.timer);
  runtime.timer = null;
  runtime.running = false;
  runtime.stopping = true;
  runtime.target = Math.floor(Math.random() * runtime.candidates.length);
  const segmentAngle = 360 / runtime.candidates.length;
  const edgeMargin = Math.min(segmentAngle * 0.16, 18);
  const randomPosition = edgeMargin + Math.random() * (segmentAngle - (edgeMargin * 2));
  runtime.targetRotation = Math.ceil(runtime.rotation / 360) * 360
    + (3 * 360)
    + (runtime.target * segmentAngle)
    + randomPosition;
  runtime.rotation = runtime.targetRotation;
  updateRewardModal(scope);
  runtime.timeout = setTimeout(() => {
    runtime.index = runtime.target;
    runtime.stopping = false;
    runtime.result = {
      label: `${scope === "annual" ? "年間" : "今月"} ${rewardRankLabel(rewardEvaluation(scope).rank)}`,
      reward: runtime.candidates[runtime.index],
      surplusText: `実質達成額 ${yen.format(rewardEvaluation(scope).value)}`,
    };
    state.rewardLastResult = runtime.result;
    render();
    updateRewardModal(scope);
  }, 4900);
}

function closeRewardModal() {
  Object.values(rewardRouletteRuntime).forEach((runtime) => {
    clearInterval(runtime.timer);
    clearTimeout(runtime.timeout);
    runtime.running = false;
    runtime.stopping = false;
    runtime.timer = null;
    runtime.timeout = null;
  });
  const modal = document.querySelector("#reward-modal");
  if (modal) modal.hidden = true;
  renderRewards();
}

function drawReward(scope) {
  const performance = rewardEvaluation(scope);
  const rank = performance.rank;
  if (!performance.eligible) {
    alert(`${performance.label}は予算が赤字のため、ご褒美ルーレットを利用できません。`);
    return;
  }
  if (rank < 0) {
    alert(`${performance.label}はご褒美ランクに届いていません。`);
    return;
  }
  if (rank > 2) {
    alert(`${performance.label}は「${rewardRankLabel(rank)}」です。ご褒美は上位3段階のみです。`);
    return;
  }
  const candidates = state.rewardSettings[scope].levels[rank].rewards.filter((reward) => reward.trim());
  if (!candidates.length) {
    alert(`${rank + 1}段階目のご褒美候補を入力してください。`);
    return;
  }
  const reward = candidates[Math.floor(Math.random() * candidates.length)];
  state.rewardLastResult = {
    label: `${performance.label} ${rank + 1}段階目`,
    reward,
    surplusText: `実質達成額 ${yen.format(performance.value)}`,
  };
  render();
  alert(`今回のご褒美は「${reward}」です！`);
}

function renderAnnual() {
  const yearSummary = summarizeYear(state.selectedYear);
  elements.annualSummary.innerHTML = "";
  [
    ["月次見込み残高", yearSummary.monthlyForecastBalance],
    ["年間予算の実績（選択月まで）", yearSummary.annualActualBalance],
    ["年間予算の年末見込み", yearSummary.annualForecastBalance],
    ["年間見込み残高", yearSummary.yearActualBalance],
    ["年間予算との差", yearSummary.yearActualBalance - yearSummary.yearBudgetBalance],
  ].forEach(([label, value]) => elements.annualSummary.append(createSummaryItem(label, yen.format(value), value >= 0)));

  elements.monthBars.innerHTML = "";
  const maxAbs = Math.max(...yearSummary.monthly.map((month) => Math.abs(month.actualBalance)), 1);
  yearSummary.monthly.forEach((month, index) => {
    const row = document.createElement("div");
    row.className = "bar-row";
    const width = Math.max(4, Math.round((Math.abs(month.actualBalance) / maxAbs) * 100));
    row.innerHTML = `<div class="bar-label"><span>${monthNames[index]}</span><strong class="${month.actualBalance >= 0 ? "positive" : "negative"}">${yen.format(month.actualBalance)}</strong></div><div class="bar-track"><div class="bar-fill ${month.actualBalance < 0 ? "danger" : ""}" style="width:${width}%"></div></div>`;
    elements.monthBars.append(row);
  });
}

function renderExcludedAnnual() {
  const monthlyRows = monthNames.map((_, monthIndex) => summarizeScopedEntries("excluded", state.selectedYear, monthIndex)
    .filter((item) => isOutflowType(item.type) && item.actual !== 0)
    .map((item) => ({ ...item, monthIndex })));
  const monthlyTotals = monthlyRows.map((rows) => sumRows(rows, "actual"));
  const selectedRows = monthlyRows.slice(0, state.selectedMonth + 1).flat();
  const selectedTotal = monthlyTotals.slice(0, state.selectedMonth + 1).reduce((sum, value) => sum + value, 0);
  elements.excludedYtdLabel.textContent = `${state.selectedYear}年1月〜${monthNames[state.selectedMonth]}の計算外支出`;
  elements.excludedYtdTotal.textContent = yen.format(selectedTotal);
  elements.excludedMonthTotal.textContent = yen.format(monthlyTotals[state.selectedMonth]);
  elements.excludedMonthLabel.textContent = `${state.selectedYear}年${monthNames[state.selectedMonth]}の実績`;
  elements.excludedYearTotal.textContent = yen.format(monthlyTotals.reduce((sum, value) => sum + value, 0));

  const maxMonth = Math.max(...monthlyTotals, 1);
  elements.excludedMonthBars.replaceChildren();
  monthlyTotals.forEach((amount, index) => {
    const row = document.createElement("div");
    row.className = `bar-row excluded-month-row${index === state.selectedMonth ? " selected" : ""}`;
    const label = document.createElement("div");
    label.className = "bar-label";
    const month = document.createElement("span");
    month.textContent = monthNames[index];
    const value = document.createElement("strong");
    value.textContent = yen.format(amount);
    label.append(month, value);
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill danger";
    fill.style.width = `${amount > 0 ? Math.max(4, Math.round((amount / maxMonth) * 100)) : 0}%`;
    track.append(fill);
    row.append(label, track);
    elements.excludedMonthBars.append(row);
  });

  const categoryTotals = new Map();
  selectedRows.forEach((item) => {
    const category = item.category || "未分類";
    categoryTotals.set(category, (categoryTotals.get(category) || 0) + item.actual);
  });
  elements.excludedCategoryList.replaceChildren();
  if (categoryTotals.size === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "選択月までの計算外支出はありません。";
    elements.excludedCategoryList.append(empty);
  } else {
    [...categoryTotals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ja"))
      .forEach(([category, amount]) => elements.excludedCategoryList.append(createSummaryItem(category, yen.format(amount), true)));
  }

  elements.excludedDetailTable.replaceChildren();
  if (!selectedRows.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.className = "empty-state";
    cell.textContent = "選択月までの計算外支出はありません。";
    row.append(cell);
    elements.excludedDetailTable.append(row);
  } else {
    selectedRows.sort((a, b) => b.monthIndex - a.monthIndex || a.entryOrder - b.entryOrder).forEach((item) => {
      const row = document.createElement("tr");
      [monthNames[item.monthIndex], typeLabels[item.type] || item.type, item.category || "未分類", item.name || "（項目名なし）", yen.format(item.actual), item.note || ""].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      elements.excludedDetailTable.append(row);
    });
  }
}

function renderPies() {
  elements.monthlyChartAxis.value = state.chartAxis.monthly;
  elements.annualChartAxis.value = state.chartAxis.annual;
  elements.monthlyProgressAxis.value = state.chartAxis.monthlyProgress || "category";
  const monthlyRules = activeMaster("monthly");
  const annualRules = annualTotalBudgetRows(state.selectedYear);
  const calculatedMonthlyRules = monthlyRules.filter(isCalculatedType);
  const calculatedAnnualRules = annualRules.filter(isCalculatedType);
  renderPie(elements.monthlyPie, groupRows(calculatedMonthlyRules.filter((rule) => isOutflowType(rule.type)), state.chartAxis.monthly, "budget"));
  renderPie(elements.annualPie, groupRows(calculatedAnnualRules.filter((rule) => isOutflowType(rule.type)), state.chartAxis.annual, "budget"));
  renderBalanceChart(elements.monthlyBalanceChart, groupSignedRows(calculatedMonthlyRules, state.chartAxis.monthly));
  renderBalanceChart(elements.annualBalanceChart, groupSignedRows(calculatedAnnualRules, state.chartAxis.annual));
}

function renderAnalysisCharts() {
  if (elements.monthlySheetChartAxis) elements.monthlySheetChartAxis.value = state.chartAxis.monthlySheet || "category";
  if (elements.annualSheetChartAxis) elements.annualSheetChartAxis.value = state.chartAxis.annualSheet || "category";

  const monthlyRows = selectedMonthlySummary().items
    .filter(isCalculatedType)
    .map((row) => ({ ...row, budget: Number(row.actual || 0) }));
  const annualRows = annualActualRows(state.selectedYear);

  renderPie(elements.monthlySheetPie, groupRows(monthlyRows.filter((row) => isOutflowType(row.type)), state.chartAxis.monthlySheet || "category", "budget"));
  renderBalanceChart(elements.monthlySheetBalanceChart, groupSignedRows(monthlyRows, state.chartAxis.monthlySheet || "category"));
  renderPie(elements.annualSheetPie, groupRows(annualRows.filter((row) => isOutflowType(row.type)), state.chartAxis.annualSheet || "category", "budget"));
  renderBalanceChart(elements.annualSheetBalanceChart, groupSignedRows(annualRows, state.chartAxis.annualSheet || "category"));
  renderExpenseComparison(elements.monthlyExpenseComparison, expenseComparisonRows("monthly"));
  renderExpenseComparison(elements.annualExpenseComparison, expenseComparisonRows("annual"));
}

function expenseComparisonRows(scope) {
  if (scope === "monthly") {
    return selectedMonthlySummary().items
      .filter((item) => item.type === "expense")
      .map((item) => ({
        category: item.category,
        name: item.name,
        budget: Math.abs(Number(item.budget || 0)),
        actual: Math.abs(Number(item.actual || 0)),
      }));
  }

  const grouped = new Map();
  annualTotalBudgetRows(state.selectedYear)
    .filter((item) => item.type === "expense")
    .forEach((item) => {
      const key = `${item.scope}:${item.category}:${item.name}`;
      const current = grouped.get(key) || { category: item.category, name: item.name, budget: 0, actual: 0 };
      current.budget += Math.abs(Number(item.budget || 0));
      grouped.set(key, current);
    });
  annualActualRows(state.selectedYear)
    .filter((item) => item.type === "expense")
    .forEach((item) => {
      const key = `${item.scope}:${item.category}:${item.name}`;
      const current = grouped.get(key) || { category: item.category, name: item.name, budget: 0, actual: 0 };
      current.actual += Math.abs(Number(item.budget || 0));
      grouped.set(key, current);
    });
  return [...grouped.values()];
}

function renderExpenseComparison(container, rows) {
  if (!container) return;
  if (!rows.length) {
    container.innerHTML = `<div class="empty-state">支出データがありません</div>`;
    return;
  }
  const max = Math.max(...rows.map((row) => Math.max(row.budget, row.actual)), 1);
  const body = rows.map((row) => {
    const difference = row.budget - row.actual;
    const budgetWidth = Math.round((row.budget / max) * 100);
    const actualWidth = Math.round((row.actual / max) * 100);
    const differenceClass = difference < 0 ? "negative" : "positive";
    return `
      <div class="expense-comparison-row">
        <div class="expense-comparison-title">
          <span>${escapeHtml(row.category)} / ${escapeHtml(row.name)}</span>
          <strong class="${differenceClass}">差額 ${yen.format(difference)}</strong>
        </div>
        <div class="expense-comparison-line">
          <span class="expense-comparison-label">予算</span>
          <div class="expense-comparison-track"><div class="expense-comparison-bar budget" style="width:${budgetWidth}%"></div></div>
          <strong>${yen.format(row.budget)}</strong>
        </div>
        <div class="expense-comparison-line">
          <span class="expense-comparison-label">実績</span>
          <div class="expense-comparison-track"><div class="expense-comparison-bar actual ${difference < 0 ? "over" : ""}" style="width:${actualWidth}%"></div></div>
          <strong>${yen.format(row.actual)}</strong>
        </div>
      </div>
    `;
  }).join("");
  container.innerHTML = `
    <div class="expense-comparison-legend"><span><i class="budget"></i>予算</span><span><i class="actual"></i>実績</span><span>差額 = 予算 - 実績</span></div>
    ${body}
  `;
}

function renderLifePlan() {
  if (!elements.lifeAssetTable) return;
  renderLifeBaseSelectors();
  renderLifeMembers();
  renderLifeEducationSettings();
  renderLifeIncomeScenarios();
  renderLifePensionSettings();
  renderLifeAssets();
  renderLifeContributions();
  renderLifeEvents();
  renderLifeProjection();
  setupLifePanelCollapse();
}

function renderLifeBaseSelectors() {
  elements.lifeBaseYear.innerHTML = "";
  const years = [...new Set([...state.years, state.lifePlan.baseYear, state.selectedYear])]
    .filter((year) => Number.isInteger(Number(year)))
    .map(Number)
    .sort((a, b) => a - b);
  years.forEach((year) => {
    const option = document.createElement("option");
    option.value = year;
    option.textContent = `${year}年`;
    option.selected = year === state.lifePlan.baseYear;
    elements.lifeBaseYear.append(option);
  });

  elements.lifeBaseMonth.innerHTML = "";
  monthNames.forEach((monthName, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = monthName;
    option.selected = index === state.lifePlan.baseMonth;
    elements.lifeBaseMonth.append(option);
  });
}

function setupLifePanelCollapse() {
  const panels = document.querySelectorAll("#life-view .life-grid > .panel, #life-view > .panel");
  panels.forEach((panel, index) => {
    const key = `life-panel-${index}`;
    const heading = panel.querySelector(".panel-heading");
    if (!heading) return;
    panel.dataset.collapseKey = key;
    panel.classList.toggle("collapsed-panel", Boolean(state.lifeCollapsed?.[key]));
    let button = heading.querySelector(".collapse-button");
    if (!button) {
      button = document.createElement("button");
      button.className = "ghost-button collapse-button";
      button.type = "button";
      heading.append(button);
    }
    button.textContent = state.lifeCollapsed?.[key] ? "開く" : "閉じる";
    button.setAttribute("aria-expanded", state.lifeCollapsed?.[key] ? "false" : "true");
    button.onclick = () => {
      state.lifeCollapsed = state.lifeCollapsed || {};
      state.lifeCollapsed[key] = !state.lifeCollapsed[key];
      render();
    };
  });
}

function renderLifeMembers() {
  elements.lifeMemberTable.innerHTML = "";
  state.lifePlan.members.forEach((member, index) => {
    const roleOptions = relationshipChoices(member.role);
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input class="cell-input text-input member-name" type="text" value="${escapeAttribute(member.name)}" /></td>
      <td>
        <select class="cell-input member-role">
          ${roleOptions.map((role) => `<option value="${escapeAttribute(role)}"${member.role === role ? " selected" : ""}>${escapeHtml(role)}</option>`).join("")}
        </select>
      </td>
      <td>
        <select class="cell-input member-gender">
          <option value="unspecified"${member.gender === "unspecified" ? " selected" : ""}>未設定</option>
          <option value="male"${member.gender === "male" ? " selected" : ""}>男性</option>
          <option value="female"${member.gender === "female" ? " selected" : ""}>女性</option>
        </select>
      </td>
      <td><input class="cell-input text-input member-birthday" type="text" inputmode="numeric" placeholder="YYYY-MM-DD" value="${escapeAttribute(formatBirthdayForInput(member.birthday))}" /></td>
      <td><input class="cell-input number-input member-retirement" type="number" inputmode="numeric" min="0" value="${member.retirementAge}" ${index === 0 ? "" : "disabled"} /></td>
      <td>
        <select class="cell-input member-dependent-of">
          <option value="">なし</option>
          ${state.lifePlan.members
            .filter((item) => item.id !== member.id)
            .map((item) => `<option value="${escapeAttribute(item.id)}"${member.dependentOf === item.id ? " selected" : ""}>${escapeHtml(item.name || item.role)}</option>`)
            .join("")}
        </select>
      </td>
      <td><button class="icon-button remove-row" type="button" aria-label="削除" ${index === 0 ? "disabled" : ""}>x</button></td>
    `;
    row.querySelector(".member-name").addEventListener("change", (event) => updateLifeMember(member.id, { name: event.target.value }));
    row.querySelector(".member-role").addEventListener("change", (event) => updateLifeMember(member.id, { role: event.target.value }));
    row.querySelector(".member-gender").addEventListener("change", (event) => updateLifeMember(member.id, { gender: event.target.value }));
    row.querySelector(".member-birthday").addEventListener("change", (event) => updateLifeMember(member.id, { birthday: normalizeBirthdayInput(event.target.value) }));
    row.querySelector(".member-retirement").addEventListener("change", (event) => updateLifeMember(member.id, { retirementAge: Number(event.target.value) }));
    row.querySelector(".member-dependent-of").addEventListener("change", (event) => updateLifeMember(member.id, { dependentOf: event.target.value }));
    row.querySelector(".remove-row").addEventListener("click", () => removeLifeMember(member.id));
    elements.lifeMemberTable.append(row);
  });
}

function renderLifeEducationSettings() {
  if (!elements.lifeEducationTable) return;
  elements.lifeEducationTable.innerHTML = "";
  const children = state.lifePlan.members.filter(isChildMember);
  if (!children.length) {
    elements.lifeEducationTable.innerHTML = `<tr><td colspan="6" class="empty-state">子供を追加すると教育費テンプレを設定できます</td></tr>`;
    return;
  }
  children.forEach((member) => {
    const path = normalizeEducationPath(member.educationPath);
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(member.name || member.role)}</td>
      ${educationTemplates.map((template) => `
        <td>
          <select class="cell-input education-path-select" data-member-id="${escapeAttribute(member.id)}" data-stage="${escapeAttribute(template.key)}">
            <option value="public"${path[template.key] === "public" ? " selected" : ""}>${schoolTypeLabels.public}</option>
            <option value="private"${path[template.key] === "private" ? " selected" : ""}>${schoolTypeLabels.private}</option>
          </select>
        </td>
      `).join("")}
    `;
    elements.lifeEducationTable.append(row);
  });
  elements.lifeEducationTable.querySelectorAll(".education-path-select").forEach((select) => {
    select.addEventListener("change", (event) => updateEducationPath(event.target.dataset.memberId, event.target.dataset.stage, event.target.value));
  });
}

function renderLifeIncomeScenarios() {
  if (!elements.lifeIncomeTable) return;
  elements.lifeIncomeTable.innerHTML = "";
  const members = state.lifePlan.members;
  const years = lifeProjectionYearList();
  const header = document.createElement("tr");
  header.innerHTML = `<th>年</th>${members.map((member) => `<th>${escapeHtml(member.name || member.role)}</th>`).join("")}<th>家族手取り合計</th>`;
  elements.lifeIncomeTable.append(header);
  years.forEach((year) => {
    const row = document.createElement("tr");
    const familyIncome = familyIncomeDisplayForYear(year);
    row.innerHTML = `<td>${year}年</td>${members.map((member) => {
      const scenario = incomeScenarioForExactYear(member.id, year);
      const effective = incomeScenarioForMemberYear(member.id, year);
      const net = effective ? Math.round(Number(effective.grossIncome || 0) * takeHomeRateForScenarioWithDependents(effective, year)) : 0;
      return `
        <td>
          <input class="cell-input number-input income-grid-gross" type="text" inputmode="numeric" data-member-id="${escapeAttribute(member.id)}" data-year="${year}" value="${scenario ? formatInputNumber(scenario.grossIncome) : ""}" placeholder="${effective ? yen.format(effective.grossIncome) : "未設定"}" />
          <div class="input-subtext">手取り ${yen.format(net)}</div>
        </td>
      `;
    }).join("")}<td><strong>${yen.format(familyIncome.amount)}</strong><div class="input-subtext">${familyIncome.source}</div></td>`;
    elements.lifeIncomeTable.append(row);
  });
  elements.lifeIncomeTable.querySelectorAll(".income-grid-gross").forEach((input) => {
    attachNumberInput(input);
    input.addEventListener("change", (event) => updateIncomeScenarioCell(event.target.dataset.memberId, Number(event.target.dataset.year), event.target.value));
    input.addEventListener("blur", (event) => updateIncomeScenarioCell(event.target.dataset.memberId, Number(event.target.dataset.year), event.target.value));
  });
}

function renderLifePensionSettings() {
  if (!elements.lifePensionTable) return;
  elements.lifePensionTable.innerHTML = "";
  const members = state.lifePlan.members.filter((member) => !isChildMember(member));
  if (!members.length) {
    elements.lifePensionTable.innerHTML = `<tr><td colspan="5" class="empty-state">年金対象者がありません</td></tr>`;
    return;
  }
  members.forEach((member) => {
    const estimate = estimatePensionAnnual(member);
    const reflected = Number(member.pensionManualAnnual || 0) > 0 ? Number(member.pensionManualAnnual || 0) : estimate;
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(member.name || member.role)}</td>
      <td>
        <select class="cell-input pension-type" data-member-id="${escapeAttribute(member.id)}">
          ${Object.entries(pensionTypeLabels).map(([value, label]) => `<option value="${value}"${(member.pensionType || "auto") === value ? " selected" : ""}>${label}</option>`).join("")}
        </select>
        <div class="input-subtext">現在判定: ${pensionTypeLabels[effectivePensionTypeForMemberYear(member, state.lifePlan.baseYear)]}</div>
      </td>
      <td><input class="cell-input number-input pension-start-age" type="number" inputmode="numeric" min="60" max="75" value="${Number(member.pensionStartAge || 65)}" data-member-id="${escapeAttribute(member.id)}" /></td>
      <td><input class="cell-input number-input pension-past-years" type="number" inputmode="decimal" min="0" step="0.5" value="${Number(member.pastEmployeePensionYears || 0)}" data-member-id="${escapeAttribute(member.id)}" /></td>
      <td><input class="cell-input number-input pension-past-income" type="text" inputmode="numeric" value="${member.pastAverageGrossIncome ? formatInputNumber(member.pastAverageGrossIncome) : ""}" placeholder="例 3,500,000" data-member-id="${escapeAttribute(member.id)}" /></td>
      <td>${yen.format(estimate)}</td>
      <td><input class="cell-input number-input pension-manual" type="text" inputmode="numeric" value="${member.pensionManualAnnual ? formatInputNumber(member.pensionManualAnnual) : ""}" placeholder="空欄なら自動" data-member-id="${escapeAttribute(member.id)}" /></td>
      <td><strong>${yen.format(reflected)}</strong></td>
    `;
    elements.lifePensionTable.append(row);
  });
  elements.lifePensionTable.querySelectorAll(".pension-type").forEach((select) => {
    select.addEventListener("change", (event) => updateLifeMember(event.target.dataset.memberId, { pensionType: event.target.value }));
  });
  elements.lifePensionTable.querySelectorAll(".pension-start-age").forEach((input) => {
    input.addEventListener("change", (event) => updateLifeMember(event.target.dataset.memberId, { pensionStartAge: Number(event.target.value || 65) }));
  });
  elements.lifePensionTable.querySelectorAll(".pension-past-years").forEach((input) => {
    input.addEventListener("change", (event) => updateLifeMember(event.target.dataset.memberId, { pastEmployeePensionYears: Number(event.target.value || 0) }));
  });
  elements.lifePensionTable.querySelectorAll(".pension-past-income").forEach((input) => {
    attachNumberInput(input);
    input.addEventListener("change", (event) => updateLifeMember(event.target.dataset.memberId, { pastAverageGrossIncome: parseNumberInput(event.target.value) }));
    input.addEventListener("blur", (event) => updateLifeMember(event.target.dataset.memberId, { pastAverageGrossIncome: parseNumberInput(event.target.value) }));
  });
  elements.lifePensionTable.querySelectorAll(".pension-manual").forEach((input) => {
    attachNumberInput(input);
    input.addEventListener("change", (event) => updateLifeMember(event.target.dataset.memberId, { pensionManualAnnual: parseNumberInput(event.target.value) }));
    input.addEventListener("blur", (event) => updateLifeMember(event.target.dataset.memberId, { pensionManualAnnual: parseNumberInput(event.target.value) }));
  });
}

function renderLifeAssets() {
  elements.lifeAssetTable.innerHTML = "";
  const savingsNames = lifeAssetRows().map((asset) => asset.name);
  lifeAssetRows().forEach((asset) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input class="cell-input text-input asset-name" type="text" list="life-asset-name-list" value="${escapeAttribute(asset.name)}" ${asset.fixed ? "disabled" : ""} /></td>
      <td><input class="cell-input number-input asset-amount" type="text" inputmode="numeric" value="${formatInputNumber(asset.amount)}" /></td>
      <td><input class="cell-input number-input asset-end-year" type="number" inputmode="numeric" min="${state.lifePlan.baseYear}" value="${asset.contributionEndYear || ""}" placeholder="空欄=100歳まで" ${asset.isCash ? "disabled" : ""} /></td>
      <td><input class="cell-input rate-input asset-rate" type="number" inputmode="decimal" step="0.1" value="${asset.rate}" /></td>
      <td>
        <select class="cell-input asset-method">
          <option value="simple"${asset.method === "simple" ? " selected" : ""}>単利・利益は現金へ</option>
          <option value="compound"${asset.method === "compound" ? " selected" : ""}>複利・再投資</option>
        </select>
      </td>
      <td><button class="icon-button remove-row" type="button" aria-label="削除" ${asset.fixed ? "disabled" : ""}>x</button></td>
    `;
    row.querySelector(".asset-name").addEventListener("change", (event) => updateLifeAsset(asset.key, { name: event.target.value }));
    attachNumberInput(row.querySelector(".asset-amount"));
    row.querySelector(".asset-amount").addEventListener("change", (event) => updateLifeAsset(asset.key, { amount: parseNumberInput(event.target.value) }));
    row.querySelector(".asset-end-year").addEventListener("change", (event) => updateLifeAsset(asset.key, { contributionEndYear: normalizeEndYear(event.target.value) }));
    row.querySelector(".asset-rate").addEventListener("change", (event) => updateLifeAsset(asset.key, { rate: Number(event.target.value) }));
    row.querySelector(".asset-method").addEventListener("change", (event) => updateLifeAsset(asset.key, { method: event.target.value }));
    row.querySelector(".remove-row").addEventListener("click", () => removeLifeAsset(asset.key));
    elements.lifeAssetTable.append(row);
  });
  ensureDatalist("life-asset-name-list", savingsNames);
}

function renderLifeContributions() {
  if (!elements.lifeContributionTable) return;
  const assets = lifeAssetRows().filter((asset) => !asset.isCash);
  elements.lifeContributionTable.innerHTML = "";
  if (!assets.length) {
    elements.lifeContributionTable.innerHTML = `<tr><td class="empty-state">積立対象の資産がありません</td></tr>`;
    return;
  }
  const years = lifeProjectionYearList();
  const header = document.createElement("tr");
  header.innerHTML = `<th>年</th>${assets.map((asset) => `<th>${escapeHtml(asset.name)}</th>`).join("")}`;
  elements.lifeContributionTable.append(header);
  years.forEach((year) => {
    const row = document.createElement("tr");
    row.innerHTML = `<td>${year}年</td>${assets.map((asset) => {
      const auto = defaultAssetContribution(asset.name, year);
      const manual = asset.contributionOverrides?.[year];
      const inherited = manual === undefined ? effectiveAssetContributionOverride(asset, year) : undefined;
      const value = manual === undefined ? "" : formatInputNumber(manual);
      const disabled = !isAssetContributionActive(asset, year);
      const placeholder = inherited === undefined ? yen.format(auto) : `引継 ${yen.format(inherited)}`;
      return `<td><input class="cell-input number-input contribution-input" type="text" inputmode="numeric" data-asset-key="${escapeAttribute(asset.key)}" data-year="${year}" value="${value}" placeholder="${placeholder}" ${disabled ? "disabled" : ""} /></td>`;
    }).join("")}`;
    elements.lifeContributionTable.append(row);
  });
  elements.lifeContributionTable.querySelectorAll(".contribution-input").forEach((input) => {
    attachNumberInput(input);
    input.addEventListener("change", (event) => {
      updateAssetContributionOverride(event.target.dataset.assetKey, Number(event.target.dataset.year), event.target.value);
    });
  });
}

function renderLifeEvents() {
  elements.lifeEventTable.innerHTML = "";
  state.lifePlan.events.forEach((eventItem) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input class="cell-input number-input event-year" type="number" inputmode="numeric" value="${eventItem.year}" /></td>
      <td>
        <select class="cell-input event-type">
          <option value="expense"${normalizeEventType(eventItem.type) === "expense" ? " selected" : ""}>支出</option>
          <option value="income"${normalizeEventType(eventItem.type) === "income" ? " selected" : ""}>収入</option>
        </select>
      </td>
      <td>
        <select class="cell-input event-member">
          <option value="">全体</option>
          ${state.lifePlan.members.map((member) => `<option value="${member.id}"${eventItem.memberId === member.id ? " selected" : ""}>${escapeHtml(member.name || member.role)}</option>`).join("")}
        </select>
      </td>
      <td><input class="cell-input text-input event-name" type="text" value="${escapeAttribute(eventItem.name)}" placeholder="入学金など" /></td>
      <td><input class="cell-input number-input event-amount" type="text" inputmode="numeric" value="${formatInputNumber(eventItem.amount)}" /></td>
      <td><button class="icon-button remove-row" type="button" aria-label="削除">x</button></td>
    `;
    row.querySelector(".event-year").addEventListener("change", (event) => updateLifeEvent(eventItem.id, { year: Number(event.target.value) }));
    row.querySelector(".event-type").addEventListener("change", (event) => updateLifeEvent(eventItem.id, { type: normalizeEventType(event.target.value) }));
    row.querySelector(".event-member").addEventListener("change", (event) => updateLifeEvent(eventItem.id, { memberId: event.target.value }));
    row.querySelector(".event-name").addEventListener("change", (event) => updateLifeEvent(eventItem.id, { name: event.target.value }));
    attachNumberInput(row.querySelector(".event-amount"));
    row.querySelector(".event-amount").addEventListener("change", (event) => updateLifeEvent(eventItem.id, { amount: parseNumberInput(event.target.value) }));
    row.querySelector(".remove-row").addEventListener("click", () => removeLifeEvent(eventItem.id));
    elements.lifeEventTable.append(row);
  });
}

function renderLifeProjection() {
  const rows = buildLifeProjection();
  elements.lifeProjectionTable.innerHTML = "";
  rows.forEach((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${item.year}年末</td>
      <td>${item.selfAge === "" ? "-" : `${item.selfAge}歳`}</td>
      <td>${escapeHtml(item.eventNames || "-")}</td>
      <td class="${item.eventBalance >= 0 ? "positive" : "negative"}">${yen.format(item.eventBalance)}</td>
      <td>${item.assetSummaryHtml}</td>
      <td><strong>${yen.format(item.total)}</strong></td>
    `;
    elements.lifeProjectionTable.append(row);
  });
}

function buildLifeProjection() {
  const startYear = state.lifePlan.baseYear;
  const baseMonth = state.lifePlan.baseMonth;
  const assets = lifeAssetRows().map((asset) => {
    const amount = Number(asset.amount || 0);
    return { ...asset, amount, principal: amount };
  });
  ensureCashAsset(assets);
  const rows = [];
  for (let offset = 0; offset < lifeProjectionYears(); offset += 1) {
    const year = startYear + offset;
    applyAnnualAssetReturns(assets);

    const fromMonth = year === startYear ? baseMonth + 1 : 0;
    const contributions = budgetAssetContributions(year, fromMonth);
    lifeAssetRows().filter((asset) => !asset.isCash).forEach((asset) => {
      if (!isAssetContributionActive(asset, year)) return;
      addToAsset(assets, asset.name, assetContributionAmount(asset, year));
    });
    addToAsset(assets, CASH_ASSET_NAME, contributions.surplus);
    const pensionTotal = familyPensionIncomeForYear(year);

    const yearEvents = state.lifePlan.events.filter((eventItem) => Number(eventItem.year) === year);
    const eventBalance = yearEvents.reduce((sum, eventItem) => sum + lifeEventCashFlow(eventItem), 0);
    addToAsset(assets, CASH_ASSET_NAME, eventBalance);

    const roundedAssets = assets.map((asset) => ({ ...asset, amount: Math.round(Number(asset.amount || 0)) }));
    const total = roundedAssets.reduce((sum, asset) => sum + asset.amount, 0);
    const self = selfMember();
    const selfAge = ageAtYearEnd(self, year);
    const labels = yearEvents.map((eventItem) => eventLabel(eventItem)).filter(Boolean);
    if (selfAge !== "" && Number(self?.retirementAge || 0) === selfAge) labels.push("本人定年");
    if (pensionTotal > 0) labels.push(`年金受給 ${yen.format(pensionTotal)}`);
    rows.push({
      year,
      selfAge,
      eventNames: labels.join(" / "),
      eventBalance,
      assetSummaryHtml: formatAssetSummaryHtml(roundedAssets),
      total,
    });
  }
  return rows;
}

function formatAssetSummaryHtml(assets) {
  return assets.map((asset) => {
    const text = `${asset.name}: ${yen.format(asset.amount)}`;
    const className = asset.name === CASH_ASSET_NAME && Number(asset.amount || 0) < 0 ? "negative" : "";
    return `<span class="${className}">${escapeHtml(text)}</span>`;
  }).join(" / ");
}

function applyAnnualAssetReturns(assets) {
  assets.slice().forEach((asset) => {
    const rate = Number(asset.rate || 0) / 100;
    if (!rate) return;
    if (asset.method === "compound") {
      asset.amount *= 1 + rate;
      return;
    }
    addToAsset(assets, CASH_ASSET_NAME, Number(asset.principal || 0) * rate);
  });
}

function budgetAssetContributions(year, fromMonth = 0) {
  const startMonth = Math.min(12, Math.max(0, Number(fromMonth || 0)));
  const rows = [];
  for (let monthIndex = startMonth; monthIndex < 12; monthIndex += 1) {
    getEffectiveRules("monthly", year, monthIndex)
      .filter((row) => row.type === "savings")
      .forEach((row) => rows.push({ ...row, budget: Number(row.budget || 0) }));
  }
  if (startMonth === 0) {
    getEffectiveRules("annual", year, 11)
      .filter((row) => row.type === "savings")
      .forEach((row) => rows.push({ ...row, budget: Number(row.budget || 0) }));
  }
  const byName = {};
  rows.forEach((row) => {
    const name = row.category || CASH_ASSET_NAME;
    byName[name] = (byName[name] || 0) + Number(row.budget || 0);
  });
  const surplus = Math.max(0, Math.round(annualBudgetSurplus(year)));
  return { byName, surplus };
}

function assetContributionAmount(asset, year) {
  const manual = effectiveAssetContributionOverride(asset, year);
  if (manual !== undefined) return Number(manual || 0);
  return defaultAssetContribution(asset.name, year);
}

function effectiveAssetContributionOverride(asset, year) {
  const overrides = normalizeContributionOverrides(asset.contributionOverrides);
  const overrideYear = Object.keys(overrides)
    .map(Number)
    .filter((itemYear) => itemYear <= Number(year))
    .sort((a, b) => b - a)[0];
  return overrideYear === undefined ? undefined : overrides[overrideYear];
}

function defaultAssetContribution(assetName, year) {
  return Number(budgetAssetContributions(year).byName[assetName] || 0);
}

function isAssetContributionActive(asset, year) {
  const endYear = Number(asset.contributionEndYear || 0);
  return !endYear || Number(year) <= endYear;
}

function annualBudgetSurplus(year) {
  const pensionIncome = familyPensionIncomeForYear(year);
  if (hasIncomeScenarioForYear(year) || pensionIncome > 0) {
    return familyNetIncomeForYear(year) + pensionIncome - annualBudgetOutflowExcludingSavings(year);
  }
  return annualTotalBudgetRows(year)
    .filter(isCalculatedType)
    .reduce((sum, row) => sum + signedAmount(row, "budget"), 0);
}

function hasIncomeScenarioForYear(year) {
  return effectiveIncomeScenarios(year).some((item) => Number(item.grossIncome || 0) > 0);
}

function familyNetIncomeForYear(year) {
  const scenarios = effectiveIncomeScenarios(year);
  return scenarios.reduce((sum, scenario) => {
    const member = state.lifePlan.members.find((item) => item.id === scenario.memberId);
    if (isMemberRetired(member, year)) return sum;
    const rate = takeHomeRateForScenarioWithDependents(scenario, year);
    return sum + Math.round(Number(scenario.grossIncome || 0) * rate);
  }, 0);
}

function familyIncomeDisplayForYear(year) {
  if (hasIncomeScenarioForYear(year)) {
    return { amount: familyNetIncomeForYear(year), source: "収入シミュレーション" };
  }
  return { amount: annualBudgetIncomeForYear(year), source: "予算入力から反映" };
}

function annualBudgetIncomeForYear(year) {
  return annualTotalBudgetRows(year)
    .filter((row) => row.type === "income")
    .reduce((sum, row) => sum + Number(row.budget || 0), 0);
}

function familyPensionIncomeForYear(year) {
  return state.lifePlan.members
    .filter((member) => !isChildMember(member))
    .reduce((sum, member) => sum + pensionAnnualForMember(member, year), 0);
}

function pensionAnnualForMember(member, year) {
  const startAge = Number(member?.pensionStartAge || 65);
  const age = ageAtYearEnd(member, year);
  if (age === "" || Number(age) < startAge) return 0;
  if (Number(member.pensionManualAnnual || 0) > 0) return Number(member.pensionManualAnnual || 0);
  return estimatePensionAnnual(member);
}

function estimatePensionAnnual(member) {
  if (!member) return 0;
  const basic = BASIC_PENSION_ANNUAL;
  const employeePension = employeePensionFromPast(member) + employeePensionFromFuture(member);
  return Math.round(basic + employeePension);
}

function employeePensionFromPast(member) {
  const years = Number(member.pastEmployeePensionYears || 0);
  const gross = Number(member.pastAverageGrossIncome || 0);
  if (!years || !gross) return 0;
  return standardMonthlyRewardFromAnnualGross(gross) * EMPLOYEE_PENSION_RATE * years * 12;
}

function employeePensionFromFuture(member) {
  const retirementAge = Number(member.retirementAge || 65);
  const years = lifeProjectionYearList().filter((year) => {
    const age = ageAtYearEnd(member, year);
    return age === "" || Number(age) < retirementAge;
  });
  return years.reduce((sum, year) => {
    if (effectivePensionTypeForMemberYear(member, year) !== "second") return sum;
    const gross = grossIncomeForPensionYear(member, year);
    if (!gross) return sum;
    return sum + standardMonthlyRewardFromAnnualGross(gross) * EMPLOYEE_PENSION_RATE * 12;
  }, 0);
}

function standardMonthlyRewardFromAnnualGross(gross) {
  return Math.min(STANDARD_MONTHLY_REWARD_CAP, Math.max(0, Number(gross || 0) / 12));
}

function grossIncomeForPensionYear(member, year) {
  const scenario = incomeScenarioForMemberYear(member.id, year);
  if (scenario) return Number(scenario.grossIncome || 0);
  if (member.id === selfMember()?.id && Number(year) === Number(state.lifePlan.baseYear || state.selectedYear || 2026)) return annualBudgetIncomeForYear(year);
  return 0;
}

function effectivePensionTypeForMemberYear(member, year) {
  const selected = member?.pensionType || "auto";
  if (selected !== "auto") return selected;
  const gross = grossIncomeForPensionYear(member, year);
  if (member?.dependentOf && gross < DEPENDENT_INCOME_LIMIT && gross < SHORT_WORKER_EMPLOYEE_PENSION_LINE) return "third";
  if (gross >= SHORT_WORKER_EMPLOYEE_PENSION_LINE) return "second";
  return member?.dependentOf ? "third" : "first";
}

function isMemberRetired(member, year) {
  const age = ageAtYearEnd(member, year);
  if (age === "") return false;
  return Number(age) >= Number(member?.retirementAge || 65);
}

function annualBudgetOutflowExcludingSavings(year) {
  return annualTotalBudgetRows(year)
    .filter((row) => row.type === "expense")
    .reduce((sum, row) => sum + Number(row.budget || 0), 0);
}

function effectiveIncomeScenarios(year) {
  const grouped = new Map();
  state.lifePlan.incomeScenarios
    .filter((item) => Number(item.startYear || 0) <= Number(year))
    .forEach((item) => {
      const current = grouped.get(item.memberId);
      if (!current || Number(item.startYear || 0) >= Number(current.startYear || 0)) grouped.set(item.memberId, item);
    });
  return [...grouped.values()];
}

function incomeScenarioForMemberYear(memberId, year) {
  return state.lifePlan.incomeScenarios
    .filter((item) => item.memberId === memberId && Number(item.startYear || 0) <= Number(year))
    .sort((a, b) => Number(b.startYear || 0) - Number(a.startYear || 0))[0];
}

function incomeScenarioForExactYear(memberId, year) {
  return state.lifePlan.incomeScenarios.find((item) => item.memberId === memberId && Number(item.startYear || 0) === Number(year));
}

function takeHomeRateForScenario(scenario) {
  if (scenario.rateMode === "manual") {
    const rate = Number(scenario.manualRate || 0) / 100;
    return Math.min(1, Math.max(0, rate));
  }
  const gross = Number(scenario.grossIncome || 0);
  let rate = 0.95;
  if (gross > 10000000) rate = 0.65;
  else if (gross > 7000000) rate = 0.7;
  else if (gross > 4000000) rate = 0.75;
  else if (gross > 2000000) rate = 0.8;
  else if (gross > 1000000) rate = 0.85;
  return rate;
}

function takeHomeRateForScenarioWithDependents(scenario, year) {
  const bonus = dependentBonusForScenario(scenario, year);
  return Math.min(1, takeHomeRateForScenario(scenario) + bonus);
}

function dependentBonusForScenario(scenario, year) {
  const dependents = state.lifePlan.members.filter((member) => member.dependentOf === scenario.memberId);
  const eligibleCount = dependents.filter((member) => grossIncomeForMember(member.id, year) <= 1030000).length;
  return Math.min(0.03, eligibleCount * 0.01);
}

function grossIncomeForMember(memberId, year) {
  const scenario = effectiveIncomeScenarios(year).find((item) => item.memberId === memberId);
  return Number(scenario?.grossIncome || 0);
}

function addToAsset(assets, name, amount) {
  if (!Number(amount || 0)) return;
  const asset = assets.find((item) => item.name === name) || assets.find((item) => item.name === CASH_ASSET_NAME) || assets[0];
  if (asset) {
    asset.amount += Number(amount || 0);
    asset.principal += Number(amount || 0);
  }
}

function ensureCashAsset(assets) {
  if (assets.length && assets.some((asset) => asset.name === CASH_ASSET_NAME)) return;
  assets.unshift({ id: "cash-runtime", name: CASH_ASSET_NAME, amount: 0, principal: 0, rate: 0, method: "simple" });
}

function lifeAssetRows() {
  const savingsNames = savingsAssetNames();
  const savingsSet = new Set(savingsNames);
  const savedCash = state.lifePlan.assets.find((asset) => asset.id === "cash" || asset.name === CASH_ASSET_NAME);
  const cashRow = {
    ...(savedCash || {}),
    key: "cash",
    id: savedCash?.id || "cash",
    name: CASH_ASSET_NAME,
    amount: Number(savedCash?.amount || 0),
    rate: Number(savedCash?.rate || 0),
    method: savedCash?.method === "compound" ? "compound" : "simple",
    contributionEndYear: "",
    contributionOverrides: {},
    fixed: true,
    isCash: true,
  };
  const fixedRows = savingsNames.map((name) => {
    const saved = state.lifePlan.assets.find((asset) => asset.name === name);
    return {
      ...(saved || {}),
      key: `saving:${name}`,
      id: saved?.id || `saving:${name}`,
      name,
      amount: Number(saved?.amount || 0),
      rate: Number(saved?.rate || 0),
      method: saved?.method === "compound" ? "compound" : "simple",
      contributionEndYear: saved?.contributionEndYear ? Number(saved.contributionEndYear) : "",
      contributionOverrides: normalizeContributionOverrides(saved?.contributionOverrides),
      fixed: true,
    };
  });
  const customRows = state.lifePlan.assets
    .filter((asset) => asset.userAdded && !savingsSet.has(asset.name) && asset.name !== CASH_ASSET_NAME && asset.id !== "cash")
    .map((asset) => ({
      ...asset,
      key: asset.id,
      contributionEndYear: asset.contributionEndYear ? Number(asset.contributionEndYear) : "",
      contributionOverrides: normalizeContributionOverrides(asset.contributionOverrides),
      fixed: false,
    }));
  return [cashRow, ...fixedRows, ...customRows];
}

function findOrCreateSavedAssetForKey(key) {
  if (String(key) === "cash") {
    let asset = state.lifePlan.assets.find((item) => item.id === "cash" || item.name === CASH_ASSET_NAME);
    if (!asset) {
      asset = { id: "cash", name: CASH_ASSET_NAME, amount: 0, rate: 0, method: "simple", contributionEndYear: "", contributionOverrides: {}, userAdded: false };
      state.lifePlan.assets.unshift(asset);
    }
    asset.id = asset.id || "cash";
    asset.name = CASH_ASSET_NAME;
    asset.userAdded = false;
    asset.contributionOverrides = normalizeContributionOverrides(asset.contributionOverrides);
    return asset;
  }
  if (String(key).startsWith("saving:")) {
    const name = String(key).slice("saving:".length);
    let asset = state.lifePlan.assets.find((item) => item.name === name);
    if (!asset) {
      asset = { id: makeId(), name, amount: 0, rate: 0, method: "simple", contributionEndYear: "", contributionOverrides: {}, userAdded: false };
      state.lifePlan.assets.push(asset);
    }
    return asset;
  }
  return state.lifePlan.assets.find((item) => item.id === key);
}

function updateLifeAsset(key, patch) {
  const asset = findOrCreateSavedAssetForKey(key);
  if (!asset) return;
  if (String(key) === "cash") {
    delete patch.name;
    delete patch.contributionEndYear;
    delete patch.contributionOverrides;
  }
  if (String(key).startsWith("saving:")) delete patch.name;
  Object.assign(asset, patch);
  render();
}

function updateAssetContributionOverride(key, year, value) {
  const asset = findOrCreateSavedAssetForKey(key);
  if (!asset) return;
  asset.contributionOverrides = normalizeContributionOverrides(asset.contributionOverrides);
  if (!String(value || "").trim()) delete asset.contributionOverrides[year];
  else asset.contributionOverrides[year] = parseNumberInput(value);
  render();
}

function updateLifeMember(id, patch) {
  const member = state.lifePlan.members.find((item) => item.id === id);
  if (!member) return;
  Object.assign(member, patch);
  if (member.dependentOf === member.id) member.dependentOf = "";
  render();
}

function updateEducationPath(memberId, stage, value) {
  const member = state.lifePlan.members.find((item) => item.id === memberId);
  if (!member) return;
  member.educationPath = normalizeEducationPath(member.educationPath);
  if (Object.hasOwn(defaultEducationPath, stage)) {
    member.educationPath[stage] = value === "private" ? "private" : "public";
    removeEducationTemplateEvents(memberId, stage);
  }
  render();
}

function updateIncomeScenario(id, patch) {
  const scenario = state.lifePlan.incomeScenarios.find((item) => item.id === id);
  if (!scenario) return;
  Object.assign(scenario, patch);
  render();
}

function updateIncomeScenarioCell(memberId, year, value) {
  const rawValue = String(value || "").trim();
  let scenario = incomeScenarioForExactYear(memberId, year);
  if (!rawValue) {
    if (scenario) state.lifePlan.incomeScenarios = state.lifePlan.incomeScenarios.filter((item) => item.id !== scenario.id);
    render();
    return;
  }
  const previous = incomeScenarioForMemberYear(memberId, Number(year) - 1);
  if (!scenario) {
    scenario = {
      id: makeId(),
      startYear: Number(year),
      memberId,
      grossIncome: 0,
      dependentOf: previous?.dependentOf || "",
      rateMode: previous?.rateMode || "auto",
      manualRate: Number(previous?.manualRate || 0),
    };
    state.lifePlan.incomeScenarios.push(scenario);
  }
  scenario.grossIncome = parseNumberInput(rawValue);
  render();
}

function updateLifeEvent(id, patch) {
  const eventItem = state.lifePlan.events.find((item) => item.id === id);
  if (!eventItem) return;
  Object.assign(eventItem, patch);
  render();
}

function removeLifeAsset(key) {
  if (String(key) === "cash") return;
  if (String(key).startsWith("saving:")) return;
  state.lifePlan.assets = state.lifePlan.assets.filter((item) => item.id !== key);
  render();
}

function removeLifeMember(id) {
  if (state.lifePlan.members[0]?.id === id) return;
  state.lifePlan.members = state.lifePlan.members.filter((item) => item.id !== id);
  state.lifePlan.members.forEach((member) => {
    if (member.dependentOf === id) member.dependentOf = "";
  });
  state.lifePlan.events = state.lifePlan.events.filter((eventItem) => eventItem.memberId !== id || !eventItem.templateKey);
  state.lifePlan.events.forEach((eventItem) => {
    if (eventItem.memberId === id) eventItem.memberId = "";
  });
  render();
}

function removeLifeEvent(id) {
  state.lifePlan.events = state.lifePlan.events.filter((item) => item.id !== id);
  render();
}

function removeIncomeScenario(id) {
  state.lifePlan.incomeScenarios = state.lifePlan.incomeScenarios.filter((item) => item.id !== id);
  render();
}

function addLifeAsset() {
  state.lifePlan.assets.push({ id: makeId(), name: "", amount: 0, rate: 0, method: "simple", contributionEndYear: "", contributionOverrides: {}, userAdded: true });
  render();
}

function addLifeMember() {
  state.lifePlan.members.push({
    id: makeId(),
    name: "",
    role: nextChildRole(),
    gender: "unspecified",
    birthday: "",
    retirementAge: 65,
    dependentOf: "",
    pensionType: "auto",
    pensionStartAge: 65,
    pensionManualAnnual: 0,
    pastEmployeePensionYears: 0,
    pastAverageGrossIncome: 0,
    educationPath: normalizeEducationPath(),
  });
  render();
}

function addLifeEvent() {
  state.lifePlan.events.push({ id: makeId(), year: state.selectedYear, type: "expense", memberId: "", name: "", amount: 0 });
  render();
}

function addIncomeScenario() {
  state.lifePlan.incomeScenarios.push({
    id: makeId(),
    startYear: state.lifePlan.baseYear,
    memberId: state.lifePlan.members[0]?.id || "self",
    grossIncome: 0,
    dependentOf: "",
    rateMode: "auto",
    manualRate: 0,
  });
  render();
}

function savingsAssetNames() {
  return [...new Set(state.budgetRules
    .filter((rule) => !rule.deleted && rule.type === "savings" && rule.category)
    .map((rule) => rule.category))]
    .sort((a, b) => String(a).localeCompare(String(b), "ja"));
}

function ensureDatalist(id, values) {
  let datalist = document.querySelector(`#${id}`);
  if (!datalist) {
    datalist = document.createElement("datalist");
    datalist.id = id;
    document.body.append(datalist);
  }
  datalist.innerHTML = values.map((value) => `<option value="${escapeAttribute(value)}"></option>`).join("");
}

function normalizeContributionOverrides(overrides = {}) {
  return Object.entries(overrides || {}).reduce((result, [year, value]) => {
    const numericYear = Number(year);
    if (Number.isInteger(numericYear) && numericYear >= 1900 && numericYear <= 2200) {
      result[numericYear] = Number(value || 0);
    }
    return result;
  }, {});
}

function normalizeEndYear(value) {
  const year = Number(String(value || "").replace(/[^\d]/g, ""));
  if (!year) return "";
  return Math.min(2200, Math.max(1900, year));
}

function formatBirthdayForInput(value) {
  return normalizeBirthdayInput(value);
}

function normalizeBirthdayInput(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const digits = text.replace(/[^\d]/g, "");
  if (digits.length === 8) return buildDateValue(digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8));
  const parts = text.split(/[\/\-.年月日\s]+/).filter(Boolean);
  if (parts.length >= 3) return buildDateValue(parts[0], parts[1], parts[2]);
  return text;
}

function buildDateValue(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return "";
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return "";
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function selfMember() {
  return state.lifePlan.members[0] || null;
}

function relationshipChoices(currentRole = "") {
  return [...new Set([...relationshipOptions, currentRole].filter(Boolean))];
}

function nextChildRole() {
  const used = new Set(state.lifePlan.members.map((member) => member.role));
  for (let index = 1; index <= 5; index += 1) {
    const role = `子供${index}`;
    if (!used.has(role)) return role;
  }
  return "その他";
}

function lifeProjectionYears() {
  const self = selfMember();
  const age = ageAtYearEnd(self, state.lifePlan.baseYear);
  if (age === "") return Number(state.lifePlan.years || 20);
  return Math.max(1, 100 - Number(age) + 1);
}

function lifeProjectionYearList() {
  const startYear = state.lifePlan.baseYear;
  return Array.from({ length: lifeProjectionYears() }, (_, index) => startYear + index);
}

function ageAtYearEnd(member, year) {
  if (!member?.birthday) return "";
  const birthday = new Date(member.birthday);
  if (Number.isNaN(birthday.getTime())) return "";
  let age = Number(year) - birthday.getFullYear();
  const birthdayMonth = birthday.getMonth();
  const birthdayDate = birthday.getDate();
  if (birthdayMonth === 11 && birthdayDate > 31) age -= 1;
  return age;
}

function ensureEducationTemplateEvents() {
  const memberIds = new Set(state.lifePlan.members.map((member) => member.id));
  const childIds = new Set(state.lifePlan.members.filter(isChildMember).map((member) => member.id));
  state.lifePlan.events = state.lifePlan.events.filter((eventItem) => {
    if (!eventItem.templateKey) return true;
    if (String(eventItem.templateKey).startsWith("education:") && String(eventItem.templateKey).split(":").length < 4) return false;
    return memberIds.has(eventItem.memberId) && childIds.has(eventItem.memberId);
  });
  state.lifePlan.members
    .filter(isChildMember)
    .forEach((member) => {
      member.educationPath = normalizeEducationPath(member.educationPath);
      educationTemplates.forEach((template) => {
        for (let gradeIndex = 0; gradeIndex < template.years; gradeIndex += 1) {
          const templateKey = educationTemplateKey(member.id, template.key, gradeIndex);
          const year = schoolEntranceYear(member.birthday, template.startAge + gradeIndex);
          if (!year) return;
          const schoolType = member.educationPath[template.key] === "private" ? "private" : "public";
          const amount = educationAnnualAmount(template, schoolType, gradeIndex);
          const name = educationEventName(template, schoolType, gradeIndex);
          const existing = state.lifePlan.events.find((eventItem) => eventItem.templateKey === templateKey);
          if (existing) {
            existing.year = year;
            existing.memberId = member.id;
            existing.name = name;
            existing.amount = amount;
            return;
          }
          state.lifePlan.events.push({
            id: makeId(),
            year,
            type: "expense",
            memberId: member.id,
            name,
            amount,
            templateKey,
          });
        }
      });
    });
}

function removeEducationTemplateEvents(memberId, stage) {
  const prefix = `education:${memberId}:${stage}:`;
  state.lifePlan.events = state.lifePlan.events.filter((eventItem) => !String(eventItem.templateKey || "").startsWith(prefix));
}

function isChildMember(member) {
  const role = member?.role || "";
  return /^子供\d*$/.test(role) || childRoleAliases.includes(role);
}

function educationTemplateKey(memberId, templateKey, gradeIndex = 0) {
  return `education:${memberId}:${templateKey}:${gradeIndex + 1}`;
}

function educationAnnualAmount(template, schoolType, gradeIndex) {
  if (schoolType === "private" && gradeIndex === 0 && template.privateFirstYear) return template.privateFirstYear;
  if (schoolType === "public" && gradeIndex === 0 && template.publicFirstYear) return template.publicFirstYear;
  return schoolType === "private" ? template.privateAnnual : template.publicAnnual;
}

function educationEventName(template, schoolType, gradeIndex) {
  const typeLabel = schoolType === "private" ? "私立" : (template.key === "university" ? "国立" : "公立");
  const gradeLabel = template.key === "kindergarten" ? `${gradeIndex + 1}年目` : `${gradeIndex + 1}年`;
  return `${typeLabel}${template.name} ${gradeLabel} 教育費`;
}

function schoolEntranceYear(birthdayValue, entranceAge) {
  if (!birthdayValue) return null;
  const birthday = new Date(birthdayValue);
  if (Number.isNaN(birthday.getTime())) return null;
  const month = birthday.getMonth();
  const day = birthday.getDate();
  const afterSchoolCutoff = month > 3 || (month === 3 && day > 1);
  return birthday.getFullYear() + Number(entranceAge) + (afterSchoolCutoff ? 1 : 0);
}

function eventLabel(eventItem) {
  const member = state.lifePlan.members.find((item) => item.id === eventItem.memberId);
  const memberName = member?.name || member?.role || "";
  return [memberName, eventItem.name].filter(Boolean).join(": ");
}

function normalizeEventType(type) {
  return type === "income" ? "income" : "expense";
}

function lifeEventCashFlow(eventItem) {
  const amount = Math.abs(Number(eventItem.amount || 0));
  return normalizeEventType(eventItem.type) === "income" ? amount : -amount;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttribute(value) {
  return String(value || "").replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function annualTotalBudgetRows(year) {
  const rows = [];
  monthNames.forEach((_, monthIndex) => {
    getEffectiveRules("monthly", year, monthIndex).forEach((rule) => {
      rows.push({ ...rule, budget: Number(rule.budget || 0) });
    });
  });
  getEffectiveRules("annual", year, 11).forEach((rule) => {
    rows.push({ ...rule, budget: Number(rule.budget || 0) });
  });
  return rows;
}

function annualActualRows(year) {
  const rows = [];
  const endMonthIndex = state.periodMode === "cumulative" ? state.selectedMonth : 11;
  monthNames.slice(0, endMonthIndex + 1).forEach((_, monthIndex) => {
    summarizeMonth(year, monthIndex).items.forEach((item) => {
      if (isCalculatedType(item) && Number(item.actual || 0)) rows.push({ ...item, budget: Number(item.actual || 0) });
    });
    (state.annualEntries[monthKey(year, monthIndex)] || []).forEach((entry) => {
      if (entry.deleted || !Number(entry.actual || 0)) return;
      const item = getEntryItem("annual", entry, year, monthIndex);
      if (item && isCalculatedType(item)) rows.push({ ...item, budget: Number(entry.actual || 0) });
    });
  });
  return rows;
}

function groupRows(rows, axis, budgetField, actualField) {
  const grouped = new Map();
  rows.forEach((row) => {
    const label = axis === "type" ? typeLabels[row.type] : row[axis];
    const current = grouped.get(label) || { label, budget: 0, actual: 0 };
    current.budget += Number(row[budgetField] || 0);
    current.actual += actualField ? Number(row[actualField] || 0) : 0;
    grouped.set(label, current);
  });
  return [...grouped.values()].filter((row) => row.budget || row.actual);
}

function renderPie(container, rows) {
  if (!container) return;
  const total = rows.reduce((sum, row) => sum + Math.abs(row.budget), 0);
  if (!total) {
    container.innerHTML = `<div class="empty-state">データがありません</div>`;
    return;
  }
  let cursor = 0;
  const stops = rows.map((row, index) => {
    const start = cursor;
    cursor += (Math.abs(row.budget) / total) * 100;
    return `${pieColors[index % pieColors.length]} ${start}% ${cursor}%`;
  });
  const legend = rows
    .map((row, index) => `<div class="legend-row"><span class="legend-dot" style="background:${pieColors[index % pieColors.length]}"></span><span>${row.label}</span><strong>${yen.format(row.budget)}</strong></div>`)
    .join("");
  container.innerHTML = `<div class="pie-chart" style="background: conic-gradient(${stops.join(",")})"></div><div class="pie-legend">${legend}</div>`;
}

function groupSignedRows(rows, axis) {
  const grouped = new Map();
  rows.forEach((row) => {
    const label = axis === "type" ? typeLabels[row.type] : row[axis];
    const current = grouped.get(label) || { label, income: 0, expense: 0, net: 0 };
    const amount = Number(row.budget || 0);
    if (row.type === "income") {
      current.income += amount;
      current.net += amount;
    } else {
      current.expense += amount;
      current.net -= amount;
    }
    grouped.set(label, current);
  });
  return [...grouped.values()].filter((row) => row.income || row.expense);
}

function renderBalanceChart(container, rows) {
  if (!container) return;
  const totalIncome = rows.reduce((sum, row) => sum + row.income, 0);
  const totalExpense = rows.reduce((sum, row) => sum + row.expense, 0);
  const totalNet = totalIncome - totalExpense;
  const max = Math.max(...rows.map((row) => Math.max(row.income, row.expense)), totalIncome, totalExpense, 1);
  const summaryClass = totalNet >= 0 ? "positive" : "negative";
  const summary = `<div class="summary-item"><span>収支バランス</span><strong class="${summaryClass}">${yen.format(totalNet)}</strong></div>`;
  const detail = rows.map((row) => {
    const incomeWidth = Math.round((row.income / max) * 50);
    const expenseWidth = Math.round((row.expense / max) * 50);
    return `
      <div class="balance-row">
        <div class="bar-label">
          <span>${row.label}</span>
          <strong class="${row.net >= 0 ? "positive" : "negative"}">${yen.format(row.net)}</strong>
        </div>
        <div class="balance-scale">
          <div class="balance-fill expense" style="width:${expenseWidth}%"></div>
          <div class="balance-fill income" style="width:${incomeWidth}%"></div>
        </div>
      </div>
    `;
  }).join("");
  container.innerHTML = summary + detail;
}

function createLineItem(label, value, isPositive) {
  const row = document.createElement("div");
  row.className = "line-item";
  row.innerHTML = `<span>${label}</span><strong class="${isPositive ? "positive" : "negative"}">${value}</strong>`;
  return row;
}

function createSummaryItem(label, value, isPositive) {
  const row = document.createElement("div");
  row.className = "summary-item";
  row.innerHTML = `<span>${label}</span><strong class="${isPositive ? "positive" : "negative"}">${value}</strong>`;
  return row;
}

function sumRows(rows, field, mapper = null) {
  return rows.reduce((sum, row) => sum + Number(mapper ? mapper(row) : row[field] || 0), 0);
}

function sumSignedRows(rows, field) {
  return rows.reduce((sum, row) => sum + signedAmount(row, field), 0);
}

function appendTotalRow(tbody, values) {
  if (!tbody) return;
  const row = document.createElement("tr");
  row.className = "total-row";
  values.forEach((value) => {
    const cell = document.createElement("td");
    cell.textContent = typeof value === "number" ? yen.format(value) : value;
    row.append(cell);
  });
  tbody.append(row);
}

function renderProgressSections(container, rows, axis, budgetField, actualField) {
  const incomeRows = groupProgressRows(rows.filter((row) => row.type === "income"), axis, budgetField, actualField);
  const expenseRows = groupProgressRows(rows.filter((row) => row.type === "expense"), axis, budgetField, actualField);
  const savingsRows = groupProgressRows(rows.filter((row) => row.type === "savings"), axis, budgetField, actualField);
  container.innerHTML = "";
  if (incomeRows.length) container.append(createProgressSection("収入", "income", incomeRows));
  if (expenseRows.length) container.append(createProgressSection("支出", "expense", expenseRows));
  if (savingsRows.length) container.append(createProgressSection("貯蓄", "savings", savingsRows));
  if (!incomeRows.length && !expenseRows.length && !savingsRows.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "表示する進捗がありません";
    container.append(empty);
  }
}

function groupProgressRows(rows, axis, budgetField, actualField) {
  const grouped = new Map();
  rows.forEach((row) => {
    const label = axis === "type" ? typeLabels[row.type] : row[axis];
    const current = grouped.get(label) || { label, type: row.type, budget: 0, actual: 0 };
    current.budget += Number(row[budgetField] || 0);
    current.actual += Number(row[actualField] || 0);
    grouped.set(label, current);
  });
  return [...grouped.values()].filter((row) => row.budget || row.actual);
}

function createProgressSection(title, type, rows) {
  const section = document.createElement("section");
  section.className = `progress-section ${type}-section`;
  const totalBudget = sumRows(rows, "budget");
  const totalActual = sumRows(rows, "actual");
  section.innerHTML = `<div class="progress-section-heading"><span>${title}</span><strong>${yen.format(totalActual)} / ${yen.format(totalBudget)}</strong></div>`;
  rows.forEach((row) => section.append(createBarRow(row.label, row.actual, row.budget, row.type)));
  return section;
}

function createBarRow(label, actual, budget, type = "expense") {
  const row = document.createElement("div");
  row.className = "bar-row";
  const ratio = budget > 0 ? actual / budget : 0;
  const percent = Math.min(100, Math.max(2, Math.round(ratio * 80)));
  const tone = progressTone(type, ratio);
  row.innerHTML = `<div class="bar-label"><span>${label}</span><strong>${yen.format(actual)} / ${yen.format(budget)}</strong></div><div class="bar-track budget-marker-track"><div class="bar-budget-marker"></div><div class="bar-fill ${tone}" style="width:${percent}%"></div></div>`;
  return row;
}

function progressTone(type, ratio) {
  if (type === "income") {
    if (ratio >= 1) return "good";
    if (ratio >= 0.85) return "warn";
    return "danger";
  }
  if (ratio <= 0.85) return "good";
  if (ratio <= 1) return "warn";
  return "danger";
}

function setMoneyCell(cell, value) {
  cell.textContent = yen.format(value);
  cell.className = `${cell.className.split(" ")[0]} ${value >= 0 ? "positive" : "negative"}`;
}

function applySort(target, rows) {
  const sort = state.sortState[target];
  if (!sort) return rows;
  const sorted = rows.slice().sort((a, b) => {
    const av = sortValue(a, sort.field);
    const bv = sortValue(b, sort.field);
    if (typeof av === "number" && typeof bv === "number") return av - bv;
    return String(av).localeCompare(String(bv), "ja");
  });
  return sort.dir === "desc" ? sorted.reverse() : sorted;
}

function sortValue(row, field) {
  if (field === "scope") return scopeLabels[row.scope] || "";
  if (field === "type") return typeLabels[row.type] || "";
  if (field === "actual") return Number(row.actual || 0);
  if (field === "annualActual") return Number(row.annualActual || 0);
  if (field === "left") return Number(row.budget || 0) - Number(row.annualActual || 0);
  if (field === "diff") return row.scope ? actualDiffAmount(row) : diffAmount(row);
  if (field === "budget") return Number(row.budget || 0);
  if (field === "annualTiming") return normalizeAnnualTiming(row.annualTiming) === "yearRound" ? 0 : 1;
  if (field === "scheduledMonth") return normalizeScheduledMonth(row.scheduledMonth);
  if (field === "endMode") return normalizeEndMode(row.endMode) === "none" ? 0 : 1;
  if (field === "endDate") return ruleEndValue(row);
  return String(row[field] || "");
}

function toggleSort(target, field) {
  const current = state.sortState[target];
  state.sortState[target] = { field, dir: current?.field === field && current.dir === "asc" ? "desc" : "asc" };
  render();
}

function attachDrag(row, target) {
  const handle = row.querySelector(".drag-handle");
  if (!handle) return;
  row.draggable = false;
  handle.addEventListener("pointerdown", () => {
    row.draggable = true;
  });
  handle.addEventListener("pointerup", () => {
    row.draggable = false;
  });
  row.addEventListener("dragstart", (event) => {
    if (!event.target.closest(".drag-handle")) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData("text/plain", JSON.stringify({ target, id: row.dataset.actualKey || row.dataset.entryId || row.dataset.ruleId }));
    row.classList.add("dragging");
  });
  row.addEventListener("dragend", () => {
    row.classList.remove("dragging");
    row.draggable = false;
  });
  row.addEventListener("dragover", (event) => event.preventDefault());
  row.addEventListener("drop", (event) => {
    event.preventDefault();
    const payload = JSON.parse(event.dataTransfer.getData("text/plain") || "{}");
    const dropId = row.dataset.actualKey || row.dataset.entryId || row.dataset.ruleId;
    if (payload.target !== target || !payload.id || payload.id === dropId) return;
    reorderRows(target, payload.id, dropId);
  });
}

function reorderRows(target, fromId, toId) {
  if (target === "budget") {
    moveById(state.budgetRules, fromId, toId, "id");
    state.budgetRules.forEach((rule, index) => rule.order = index);
  } else if (target === "actual") {
    const [fromScope, actualFromId] = fromId.split(":");
    const [toScope, actualToId] = toId.split(":");
    if (fromScope !== toScope) return;
    const key = monthKey(state.selectedYear, state.selectedMonth);
    const entries = entryStorage(fromScope)[key];
    moveById(entries, actualFromId, actualToId, "id");
    entries.forEach((entry, index) => entry.order = index);
  } else {
    const key = monthKey(state.selectedYear, state.selectedMonth);
    const entries = target === "monthly" ? state.monthlyEntries[key] : state.annualEntries[key];
    moveById(entries, fromId, toId, "id");
    entries.forEach((entry, index) => entry.order = index);
  }
  state.sortState[target] = null;
  render();
}

function moveById(list, fromId, toId, key) {
  const from = list.findIndex((item) => item[key] === fromId);
  const to = list.findIndex((item) => item[key] === toId);
  if (from < 0 || to < 0) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}

document.querySelectorAll(".nav-button").forEach((button) => {
  button.addEventListener("click", () => {
    activateView(button.dataset.view);
  });
});

document.addEventListener("click", (event) => {
  const button = event.target.closest(".nav-button");
  if (!button?.dataset.view) return;
  activateView(button.dataset.view);
});

document.querySelectorAll("[data-year-flow]").forEach((button) => {
  button.addEventListener("click", () => {
    state.yearFlowMode = button.dataset.yearFlow === "balance" ? "balance" : "budget";
    saveState();
    renderYearFlow();
  });
});

elements.yearSelect.addEventListener("change", (event) => {
  state.selectedYear = Number(event.target.value);
  render();
});

elements.monthSelect.addEventListener("change", (event) => {
  state.selectedMonth = Number(event.target.value);
  render();
});

elements.periodModeSelect.addEventListener("change", (event) => {
  state.periodMode = event.target.value === "cumulative" ? "cumulative" : "single";
  render();
});

elements.monthlyChartAxis.addEventListener("change", (event) => {
  state.chartAxis.monthly = event.target.value;
  render();
});

elements.annualChartAxis.addEventListener("change", (event) => {
  state.chartAxis.annual = event.target.value;
  render();
});

elements.monthlySheetChartAxis?.addEventListener("change", (event) => {
  state.chartAxis.monthlySheet = event.target.value;
  render();
});

elements.annualSheetChartAxis?.addEventListener("change", (event) => {
  state.chartAxis.annualSheet = event.target.value;
  render();
});

elements.monthlyProgressAxis.addEventListener("change", (event) => {
  state.chartAxis.monthlyProgress = event.target.value;
  render();
});

document.querySelectorAll("[data-reward-scope]").forEach((button) => {
  button.addEventListener("click", () => {
    state.rewardScope = button.dataset.rewardScope === "annual" ? "annual" : "monthly";
    render();
  });
});
document.querySelector("#monthly-reward-start")?.addEventListener("click", () => startRewardRoulette("monthly"));
document.querySelector("#annual-reward-start")?.addEventListener("click", () => startRewardRoulette("annual"));
document.querySelector("#reward-modal-stop")?.addEventListener("click", () => {
  const activeScope = Object.entries(rewardRouletteRuntime).find(([, runtime]) => runtime.running || runtime.stopping)?.[0];
  if (activeScope) stopRewardRoulette(activeScope);
});
document.querySelector("#reward-modal-close")?.addEventListener("click", closeRewardModal);
document.querySelector("[data-reward-modal-close]")?.addEventListener("click", closeRewardModal);
elements.rewardIncomeMode?.addEventListener("change", (event) => {
  state.rewardIncomeMode[state.rewardScope] = event.target.value === "include" ? "include" : "exclude";
  render();
});

elements.lifeBaseYear.addEventListener("change", (event) => {
  state.lifePlan.baseYear = Number(event.target.value);
  if (!state.years.includes(state.lifePlan.baseYear)) state.years.push(state.lifePlan.baseYear);
  render();
});

elements.lifeBaseMonth.addEventListener("change", (event) => {
  state.lifePlan.baseMonth = Number(event.target.value);
  render();
});

document.querySelector("#add-year-button").addEventListener("click", () => {
  const suggestedYear = Math.max(...state.years) + 1;
  const answer = prompt("追加する年を入力してください。過去の年も入力できます。", suggestedYear);
  if (!answer) return;
  const year = Number(answer);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    alert("2000年から2100年の範囲で入力してください。");
    return;
  }
  if (!state.years.includes(year)) state.years.push(year);
  state.selectedYear = year;
  render();
});

document.querySelector("#add-actual-entry").addEventListener("click", addActualEntry);
document.querySelector("#match-budget-button").addEventListener("click", matchActualToBudget);
document.querySelector("#delete-selected-actual").addEventListener("click", deleteSelectedActualEntries);
elements.selectAllActual.addEventListener("change", (event) => {
  visibleActualEntries().forEach((entry) => {
    if (!entry.deleted && entry.userAdded) entry.selected = event.target.checked;
  });
  render();
});

document.querySelector("#add-budget-rule").addEventListener("click", () => {
  const scope = state.activeBudgetScope || "monthly";
  state.budgetRules.push(createBlankBudgetRule(nextOrderForScope(scope), scope));
  state.sortState.budget = null;
  render();
});

document.querySelector("#add-life-member").addEventListener("click", addLifeMember);
document.querySelector("#add-income-scenario")?.addEventListener("click", addIncomeScenario);
document.querySelector("#add-life-asset").addEventListener("click", addLifeAsset);
document.querySelector("#add-life-event").addEventListener("click", addLifeEvent);
elements.lifeAssetHelp?.addEventListener("click", () => {
  alert([
    "ライフプランニングの資産計算",
    "",
    "年間余剰: 年間トータルで余った予算は現金に追加します。",
    "単利: 元本はその資産に残し、想定%で増えた利益だけを現金に追加します。",
    "複利: 利益を同じ資産に再投資します。資産額そのものが増えます。",
    "",
    "単利で再投資すると複利とほぼ同じ考え方になるため、このアプリでは単利=現金化、複利=再投資に固定しています。",
  ].join("\n"));
});

elements.lifePensionHelp?.addEventListener("click", () => {
  alert([
    "年金受給シミュレーションの入力目安",
    "",
    "年金区分",
    "自動判定: 家族設定の扶養相手と年収から、第1号/第2号/第3号をざっくり判定します。",
    "第1号: 自営業・無職など。厚生年金部分は増えず、基礎年金中心です。",
    "第2号: 会社員・公務員など。厚生年金部分を計算します。",
    "第3号: 配偶者の扶養に入っている人。厚生年金部分は増えず、基礎年金中心です。",
    "",
    "加入期間の基本",
    "国民年金は基本的に20歳から60歳まで加入します。",
    "厚生年金は会社員・公務員などとして働いている期間に加入します。",
    "第3号被保険者は、20歳以上60歳未満で配偶者の扶養に入っている期間です。",
    "基礎年金部分は、20歳から60歳まで加入していると満額前提で考えます。",
    "",
    "過去の厚生年金年数",
    "これまで会社員・公務員などで厚生年金に入っていた年数の合計です。",
    "例: 22歳から今30歳まで会社員なら、おおよそ8年です。",
    "例: 20歳から今30歳まで会社員なら、おおよそ10年です。",
    "例: 結婚前に5年会社員、その後ずっと第3号なら、5年です。",
    "分からない場合は0でも使えますが、年金推計は少なめに出ます。",
    "",
    "過去平均年収",
    "過去の厚生年金加入期間中の額面年収のざっくり平均です。",
    "分からない場合は、ねんきん定期便が分かるまでは空欄か概算で大丈夫です。",
    "",
    "注意",
    "106万円・130万円の判定は勤務先や労働時間で変わるため、このアプリでは目安です。確実に分かる場合は年金区分を手動で選んでください。",
  ].join("\n"));
});

document.querySelector("#rewrite-budget-button").addEventListener("click", rewriteBudgetFromSelectedMonth);
document.querySelector("#delete-selected-budget").addEventListener("click", deleteSelectedBudgetRules);
elements.selectAllBudget.addEventListener("change", (event) => {
  const visibleIds = new Set(getVisibleBudgetRules().map((rule) => rule.id));
  state.budgetRules.forEach((rule) => {
    if (visibleIds.has(rule.id)) rule.selected = event.target.checked;
  });
  render();
});

document.querySelectorAll(".tab-button").forEach((button) => {
  button.addEventListener("click", () => {
    const scope = normalizeScope(button.dataset.scope);
    if (button.dataset.tabGroup === "budget") state.activeBudgetScope = scope;
    if (button.dataset.tabGroup === "actual") state.activeActualScope = scope;
    render();
  });
});

document.querySelectorAll(".sortable-header").forEach((button) => {
  button.addEventListener("click", () => toggleSort(button.dataset.target, button.dataset.field));
});

document.querySelector("#restore-backup-button").addEventListener("click", restoreLatestBackup);

elements.exportDataButton?.addEventListener("click", exportCurrentData);
elements.importDataButton?.addEventListener("click", () => elements.importDataInput?.click());
elements.importDataInput?.addEventListener("change", (event) => importDataFile(event.target.files?.[0]));

document.querySelector("#reset-button").addEventListener("click", () => {
  const ok = confirm("入力内容を初期値に戻しますか？");
  if (!ok) return;
  backupCurrentStorage();
  state = structuredClone(defaultData);
  render();
});

render();
