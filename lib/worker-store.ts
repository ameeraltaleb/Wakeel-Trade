import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  AIEmployeeData,
  CloudWorkerConfig,
  DecisionLogRecord,
  PortfolioData,
  RiskPolicyData,
  TradeRecord,
} from './types';

export interface PersistedWorkerState {
  ownerUid: string | null;
  portfolio: PortfolioData | null;
  riskPolicy: RiskPolicyData | null;
  employees: AIEmployeeData[];
  trades: TradeRecord[];
  decisionLogs: DecisionLogRecord[];
  pendingTrades: TradeRecord[];
  pendingLogs: DecisionLogRecord[];
  workerSettings: CloudWorkerConfig;
  configSyncedAt: string | null;
  lastTickAt: string | null;
  lastReportAt: string | null;
  totalTicks: number;
  lastTickSummary: string;
  cursorIndex: number;
}

const DEFAULT_WORKER_STATE: PersistedWorkerState = {
  ownerUid: null,
  portfolio: null,
  riskPolicy: null,
  employees: [],
  trades: [],
  decisionLogs: [],
  pendingTrades: [],
  pendingLogs: [],
  workerSettings: {
    reportIntervalHours: 0.5,
    instantTradeAlerts: true,
    strictLiveOnly: true,
  },
  configSyncedAt: null,
  lastTickAt: null,
  lastReportAt: null,
  totalTicks: 0,
  lastTickSummary: 'لم تُنفذ أي دورة خادمية بعد.',
  cursorIndex: 0,
};

const STORE_FILE = path.join(os.tmpdir(), 'wakeel-private-worker-state.json');

let memoryCache: PersistedWorkerState | null = null;

export function readWorkerState(): PersistedWorkerState {
  if (memoryCache) return memoryCache;

  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedWorkerState>;
      memoryCache = {
        ...DEFAULT_WORKER_STATE,
        ...parsed,
        workerSettings: {
          ...DEFAULT_WORKER_STATE.workerSettings,
          ...(parsed.workerSettings || {}),
        },
        employees: Array.isArray(parsed.employees) ? parsed.employees : [],
        trades: Array.isArray(parsed.trades) ? parsed.trades : [],
        decisionLogs: Array.isArray(parsed.decisionLogs)
          ? parsed.decisionLogs
          : [],
        pendingTrades: Array.isArray(parsed.pendingTrades)
          ? parsed.pendingTrades
          : [],
        pendingLogs: Array.isArray(parsed.pendingLogs)
          ? parsed.pendingLogs
          : [],
      };
      return memoryCache;
    }
  } catch {
    // fallback to clean default state if tmp file is corrupted
  }

  memoryCache = {
    ...DEFAULT_WORKER_STATE,
    workerSettings: { ...DEFAULT_WORKER_STATE.workerSettings },
  };
  return memoryCache;
}

export function writeWorkerState(nextState: PersistedWorkerState): void {
  memoryCache = nextState;
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(nextState), 'utf8');
  } catch {
    // keep in-memory cache if filesystem is read-only
  }
}

export function syncOwnerWorkspaceIntoWorker(params: {
  ownerUid: string;
  portfolio?: PortfolioData;
  riskPolicy?: RiskPolicyData;
  employees?: AIEmployeeData[];
  trades?: TradeRecord[];
  decisionLogs?: DecisionLogRecord[];
  workerSettings?: Partial<CloudWorkerConfig>;
  flushPendingIds?: { tradeIds?: string[]; logIds?: string[] };
}): PersistedWorkerState {
  const current = readWorkerState();

  const nextPendingTrades = params.flushPendingIds?.tradeIds?.length
    ? current.pendingTrades.filter(
        (t) => !params.flushPendingIds!.tradeIds!.includes(t.id)
      )
    : current.pendingTrades;

  const nextPendingLogs = params.flushPendingIds?.logIds?.length
    ? current.pendingLogs.filter(
        (l) => !params.flushPendingIds!.logIds!.includes(l.id)
      )
    : current.pendingLogs;

  // Preserve any pending offline trades not yet merged in client payload
  let mergedTrades = params.trades ?? current.trades;
  if (params.trades && nextPendingTrades.length > 0) {
    const map = new Map<string, TradeRecord>();
    params.trades.forEach((t) => map.set(t.id, t));
    nextPendingTrades.forEach((t) => map.set(t.id, t));
    mergedTrades = Array.from(map.values())
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 60);
  }

  let mergedLogs = params.decisionLogs ?? current.decisionLogs;
  if (params.decisionLogs && nextPendingLogs.length > 0) {
    const map = new Map<string, DecisionLogRecord>();
    params.decisionLogs.forEach((l) => map.set(l.id, l));
    nextPendingLogs.forEach((l) => map.set(l.id, l));
    mergedLogs = Array.from(map.values())
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 50);
  }

  const next: PersistedWorkerState = {
    ...current,
    ownerUid: params.ownerUid,
    portfolio: params.portfolio ?? current.portfolio,
    riskPolicy: params.riskPolicy ?? current.riskPolicy,
    employees: params.employees ?? current.employees,
    trades: mergedTrades,
    decisionLogs: mergedLogs,
    pendingTrades: nextPendingTrades,
    pendingLogs: nextPendingLogs,
    workerSettings: {
      ...current.workerSettings,
      ...(params.workerSettings || {}),
    },
    configSyncedAt: new Date().toISOString(),
  };

  writeWorkerState(next);
  return next;
}
