'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  BarChart3,
  Cloud,
  Eye,
  FileText,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Pause,
  Play,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useFirebaseAuth } from '@/lib/firebase-provider';
import {
  closeOpenTrade,
  loadOrBootstrapWorkspace,
  persistCommitteeOutcome,
  publishPublicShowcase,
  saveAIEmployee,
  saveRiskPolicy,
  syncPendingWorkerRecordsToFirestore,
  updatePortfolioControls,
} from '@/lib/firestore-service';
import {
  AIEmployeeData,
  CloudWorkerConfig,
  CloudWorkerStatusPayload,
  CommitteeEvaluationResponse,
  DecisionLogRecord,
  DEFAULT_WATCHLIST,
  ExchangeConnectorStatus,
  MarketSnapshot,
  PortfolioData,
  PRIVATE_OWNER_EMAIL,
  RiskPolicyData,
  SUPPORTED_ASSETS,
  Timeframe,
  TradeRecord,
} from '@/lib/types';
import AuthLanding from './AuthLanding';
import DashboardView from './DashboardView';
import AITeamView from './AITeamView';
import MarketsView from './MarketsView';
import RiskFirewallView from './RiskFirewallView';
import AuditJournalView from './AuditJournalView';
import CloudAutomationView from './CloudAutomationView';
import PWAInstallButton from './PWAInstallButton';
import OfflineIndicator from './OfflineIndicator';

type TabId = 'dashboard' | 'team' | 'markets' | 'risk' | 'cloud' | 'journal';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'لوحة القيادة', icon: BarChart3 },
  { id: 'team', label: 'فريق الذكاء الاصطناعي', icon: Users },
  { id: 'markets', label: 'الأسواق والمنصات', icon: Globe },
  { id: 'risk', label: 'جدار المخاطر', icon: ShieldCheck },
  { id: 'cloud', label: 'التشغيل 24/7 وتيليجرام', icon: Cloud },
  { id: 'journal', label: 'سجل الصفقات والتدقيق', icon: FileText },
];

export default function TradingTerminal() {
  const {
    user,
    authReady,
    isAuthorizedOwner,
    authError,
    signingIn,
    signInWithGoogle,
    logOut,
    getIdToken,
  } = useFirebaseAuth();

  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [snapshots, setSnapshots] = useState<MarketSnapshot[]>([]);
  const [connectors, setConnectors] = useState<ExchangeConnectorStatus[]>([]);
  const [refreshingMarket, setRefreshingMarket] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTC/USDT');
  const [chartTimeframe, setChartTimeframe] = useState<Timeframe>('1h');

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [riskPolicy, setRiskPolicy] = useState<RiskPolicyData | null>(null);
  const [employees, setEmployees] = useState<AIEmployeeData[]>([]);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [decisionLogs, setDecisionLogs] = useState<DecisionLogRecord[]>([]);

  const [workerStatus, setWorkerStatus] =
    useState<CloudWorkerStatusPayload | null>(null);
  const [workerSettings, setWorkerSettings] = useState<CloudWorkerConfig>({
    reportIntervalHours: 0.5,
    instantTradeAlerts: true,
    strictLiveOnly: true,
  });
  const [loadingWorkerStatus, setLoadingWorkerStatus] = useState(false);
  const [runningWorkerTick, setRunningWorkerTick] = useState(false);
  const [sendingTelegramReport, setSendingTelegramReport] = useState(false);
  const [syncingPending, setSyncingPending] = useState(false);
  const [startingNow, setStartingNow] = useState(false);

  const [evaluatingSymbol, setEvaluatingSymbol] = useState<string | null>(null);
  const [evaluationStage, setEvaluationStage] = useState<string>('');
  const [liveEvaluation, setLiveEvaluation] =
    useState<CommitteeEvaluationResponse | null>(null);
  const [committeeError, setCommitteeError] = useState<string | null>(null);
  const [closingTradeId, setClosingTradeId] = useState<string | null>(null);
  const [liquidating, setLiquidating] = useState(false);
  const [selectedLog, setSelectedLog] = useState<DecisionLogRecord | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    tone: 'info' | 'success' | 'warn';
  } | null>(null);

  const autoPilotCursorRef = useRef(0);
  const evaluationLockRef = useRef(false);
  const slTpLockRef = useRef(false);
  const workerSettingsRef = useRef(workerSettings);
  const portfolioRef = useRef(portfolio);
  const openTradesRef = useRef<TradeRecord[]>([]);
  const tradesRef = useRef(trades);
  const employeesRef = useRef(employees);
  const riskPolicyRef = useRef(riskPolicy);
  const decisionLogsRef = useRef(decisionLogs);
  const snapshotsRef = useRef(snapshots);

  const pushToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
      setToast({ text, tone });
      setTimeout(() => {
        setToast((curr) => (curr?.text === text ? null : curr));
      }, 4800);
    },
    []
  );

  // Fetch live market snapshots for active timeframe
  const fetchMarketData = useCallback(async () => {
    setRefreshingMarket(true);
    try {
      const res = await fetch(
        `/api/market?interval=${encodeURIComponent(chartTimeframe)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        snapshots: MarketSnapshot[];
        connectors: ExchangeConnectorStatus[];
      };
      if (Array.isArray(data.snapshots)) {
        setSnapshots(data.snapshots);
      }
      if (Array.isArray(data.connectors)) {
        setConnectors(data.connectors);
      }
    } catch {
      // keep previous snapshots gracefully on transient hiccup
    } finally {
      setRefreshingMarket(false);
    }
  }, [chartTimeframe]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void fetchMarketData();
    }, 0);
    const timer = setInterval(() => {
      void fetchMarketData();
    }, 20000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, [fetchMarketData]);

  const ownerUid = isAuthorizedOwner && user ? user.uid : null;

  // Sync workspace snapshot into 24/7 Cloud Worker state
  const pushStateToCloudWorker = useCallback(
    async (payload: {
      portfolio?: PortfolioData;
      riskPolicy?: RiskPolicyData;
      employees?: AIEmployeeData[];
      trades?: TradeRecord[];
      decisionLogs?: DecisionLogRecord[];
      workerSettings?: Partial<CloudWorkerConfig>;
      flushPendingIds?: { tradeIds?: string[]; logIds?: string[] };
    }) => {
      if (!ownerUid) return null;
      const token = await getIdToken();
      if (!token) return null;
      try {
        const res = await fetch('/api/worker/status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as CloudWorkerStatusPayload;
        setWorkerStatus(data);
        if (data.workerSettings) {
          setWorkerSettings(data.workerSettings);
        }
        return data;
      } catch {
        return null;
      }
    },
    [ownerUid, getIdToken]
  );

  const fetchCloudWorkerStatus = useCallback(async () => {
    if (!ownerUid) return null;
    setLoadingWorkerStatus(true);
    try {
      const token = await getIdToken();
      if (!token) return null;
      const res = await fetch('/api/worker/status', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as CloudWorkerStatusPayload;
      setWorkerStatus(data);
      if (data.workerSettings) {
        setWorkerSettings(data.workerSettings);
      }
      return data;
    } catch {
      return null;
    } finally {
      setLoadingWorkerStatus(false);
    }
  }, [ownerUid, getIdToken]);

  // Load / bootstrap Firestore workspace strictly after authReady && authorized owner
  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!authReady || !ownerUid) {
        setPortfolio(null);
        setRiskPolicy(null);
        setEmployees([]);
        setTrades([]);
        setDecisionLogs([]);
        setWorkerStatus(null);
        return;
      }

      setLoadingWorkspace(true);
      try {
        const ws = await loadOrBootstrapWorkspace(ownerUid);
        if (cancelled) return;
        let currentPortfolio = ws.portfolio;
        let currentTrades = ws.trades;
        let currentLogs = ws.decisionLogs;

        // Check if 24/7 background worker queued trades/logs while laptop was off
        const status = await fetchCloudWorkerStatus();
        if (
          !cancelled &&
          status &&
          (status.pendingTradesCount > 0 || status.pendingLogsCount > 0)
        ) {
          const existingIds = new Set(ws.trades.map((t) => t.id));
          const { flushedLogIds, flushedTradeIds } =
            await syncPendingWorkerRecordsToFirestore({
              uid: ownerUid,
              pendingLogs: status.pendingLogs,
              pendingTrades: status.pendingTrades,
              workerPortfolio: status.workerPortfolio,
              existingTradeIds: existingIds,
            });

          if (flushedLogIds.length > 0 || flushedTradeIds.length > 0) {
            const refreshed = await loadOrBootstrapWorkspace(ownerUid);
            currentPortfolio = refreshed.portfolio;
            currentTrades = refreshed.trades;
            currentLogs = refreshed.decisionLogs;

            await pushStateToCloudWorker({
              portfolio: currentPortfolio,
              riskPolicy: refreshed.riskPolicy,
              employees: refreshed.employees,
              trades: currentTrades,
              decisionLogs: currentLogs,
              flushPendingIds: {
                logIds: flushedLogIds,
                tradeIds: flushedTradeIds,
              },
            });

            pushToast(
              `تمت مزامنة ${flushedTradeIds.length} صفقات و${flushedLogIds.length} قرارات نفّذها العامل الخلفي أثناء غيابك.`,
              'success'
            );
          }
        } else if (!cancelled) {
          await pushStateToCloudWorker({
            portfolio: ws.portfolio,
            riskPolicy: ws.riskPolicy,
            employees: ws.employees,
            trades: ws.trades,
            decisionLogs: ws.decisionLogs,
          });
        }

        if (cancelled) return;

        // Clean any legacy removed symbols (e.g. Forex/Gold) from saved watchlist
        const supportedSet = new Set(SUPPORTED_ASSETS.map((a) => a.symbol));
        const cleanedWatchlist = currentPortfolio.selectedWatchlist.filter((sym) =>
          supportedSet.has(sym)
        );
        const normalizedWatchlist =
          cleanedWatchlist.length > 0 ? cleanedWatchlist : [...DEFAULT_WATCHLIST];
        if (
          normalizedWatchlist.length !== currentPortfolio.selectedWatchlist.length ||
          normalizedWatchlist.some(
            (sym, idx) => sym !== currentPortfolio.selectedWatchlist[idx]
          )
        ) {
          currentPortfolio = {
            ...currentPortfolio,
            selectedWatchlist: normalizedWatchlist,
          };
          void updatePortfolioControls(ownerUid, {
            selectedWatchlist: normalizedWatchlist,
          });
          void pushStateToCloudWorker({ portfolio: currentPortfolio });
        }

        setPortfolio(currentPortfolio);
        setRiskPolicy(ws.riskPolicy);
        setEmployees(ws.employees);
        setTrades(currentTrades);
        setDecisionLogs(currentLogs);
        if (currentPortfolio.selectedWatchlist[0]) {
          setSelectedSymbol(currentPortfolio.selectedWatchlist[0]);
        }
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    ownerUid,
    fetchCloudWorkerStatus,
    pushStateToCloudWorker,
    pushToast,
  ]);

  const openTrades = useMemo(
    () => trades.filter((t) => t.status === 'open'),
    [trades]
  );

  // Keep refs synchronized safely outside render
  useEffect(() => {
    workerSettingsRef.current = workerSettings;
    portfolioRef.current = portfolio;
    openTradesRef.current = openTrades;
    tradesRef.current = trades;
    employeesRef.current = employees;
    riskPolicyRef.current = riskPolicy;
    decisionLogsRef.current = decisionLogs;
    snapshotsRef.current = snapshots;
  }, [
    workerSettings,
    portfolio,
    openTrades,
    trades,
    employees,
    riskPolicy,
    decisionLogs,
    snapshots,
  ]);

  // Keep sanitized public showcase in Firestore synced with owner state (no cash/P&L dollars exposed)
  const portfolioAutoPilotFlag = Boolean(
    portfolio?.autoPilotEnabled && !portfolio?.emergencyStopActive
  );
  const portfolioStartingCap = portfolio?.startingCapital ?? 100000;
  useEffect(() => {
    if (!ownerUid || !portfolioRef.current || employees.length === 0) return;
    const syncTimer = setTimeout(() => {
      void publishPublicShowcase({
        employees,
        trades,
        decisionLogs,
        snapshots: snapshotsRef.current,
        startingCapital: portfolioStartingCap,
        autoPilotEnabled: portfolioAutoPilotFlag,
      });
    }, 1200);
    return () => clearTimeout(syncTimer);
  }, [
    ownerUid,
    employees,
    trades,
    decisionLogs,
    portfolioAutoPilotFlag,
    portfolioStartingCap,
  ]);

  useEffect(() => {
    if (!ownerUid || !portfolioRef.current || snapshots.length === 0) return;
    if (slTpLockRef.current) return;

    const snapMap = new Map<string, MarketSnapshot>();
    snapshots.forEach((s) => snapMap.set(s.symbol, s));

    const strictLive = workerSettingsRef.current.strictLiveOnly;

    const triggered = openTradesRef.current.find((t) => {
      const snap = snapMap.get(t.symbol);
      if (!snap) return false;
      if (strictLive && snap.feedStatus !== 'live') return false;
      const livePx = snap.price;
      if (t.side === 'BUY') {
        return livePx <= t.stopLoss || livePx >= t.takeProfit;
      }
      return livePx >= t.stopLoss || livePx <= t.takeProfit;
    });

    if (!triggered) return;
    const snap = snapMap.get(triggered.symbol);
    if (!snap) return;

    const livePx = snap.price;
    const hitTP =
      triggered.side === 'BUY'
        ? livePx >= triggered.takeProfit
        : livePx <= triggered.takeProfit;
    const reason = hitTP
      ? 'تحقيق هدف جني الأرباح تلقائياً (Take-Profit)'
      : 'تفعيل وقف الخسارة تلقائياً (Stop-Loss)';

    slTpLockRef.current = true;
    closeOpenTrade({
      uid: ownerUid,
      trade: triggered,
      exitPrice: livePx,
      closeReason: reason,
      portfolio: portfolioRef.current,
      isStopLoss: !hitTP,
      decimals: snap.decimals,
    })
      .then(({ closedTrade, updatedPortfolio }) => {
        const nextTradesList = tradesRef.current.map((item) =>
          item.id === closedTrade.id ? closedTrade : item
        );
        setTrades(nextTradesList);
        setPortfolio(updatedPortfolio);
        pushStateToCloudWorker({
          portfolio: updatedPortfolio,
          trades: nextTradesList,
        });
        pushToast(
          `${reason} على ${closedTrade.symbol} — صافي بعد العمولات ${
            closedTrade.realizedPnl >= 0 ? '+' : '-'
          }$${Math.abs(closedTrade.realizedPnl).toFixed(2)}`,
          hitTP ? 'success' : 'warn'
        );
      })
      .finally(() => {
        slTpLockRef.current = false;
      });
  }, [snapshots, ownerUid, pushToast, pushStateToCloudWorker]);

  // Run 3-Agent Collaborating Committee + Deterministic Risk Firewall + Realism Gate
  const runCommitteeForSymbol = useCallback(
    async (symbol: string) => {
      if (!ownerUid || !portfolioRef.current || !riskPolicyRef.current) return;
      if (evaluationLockRef.current) return;

      evaluationLockRef.current = true;
      setEvaluatingSymbol(symbol);
      setCommitteeError(null);
      setEvaluationStage('طارق يحلل المؤشرات الفنية ونورة تقرأ الأخبار الحية...');

      const stageTimer = setTimeout(() => {
        setEvaluationStage(
          'فيصل يفحص سيناريو الفشل ويطبق بوابة الواقعية وجدار المخاطر...'
        );
      }, 3200);

      try {
        const res = await fetch('/api/committee/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            symbol,
            employees: employeesRef.current,
            portfolio: {
              cashBalance: portfolioRef.current.cashBalance,
              startingCapital: portfolioRef.current.startingCapital,
              dailyRealizedPnl: portfolioRef.current.dailyRealizedPnl,
              emergencyStopActive: portfolioRef.current.emergencyStopActive,
            },
            riskPolicy: riskPolicyRef.current,
            openTrades: openTradesRef.current.map((t) => ({
              symbol: t.symbol,
              notionalValue: t.notionalValue,
            })),
            strictLiveOnly: workerSettingsRef.current.strictLiveOnly,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'تعذر إتمام دورة تحليل اللجنة.');
        }

        const evaluation = data as CommitteeEvaluationResponse;
        setLiveEvaluation(evaluation);
        setSelectedSymbol(symbol);

        // Persist outcome in Firestore
        const persisted = await persistCommitteeOutcome({
          uid: ownerUid,
          evaluation,
          portfolio: portfolioRef.current,
          employees: employeesRef.current,
        });

        const nextLogs = [persisted.decisionLog, ...decisionLogsRef.current].slice(
          0,
          40
        );
        const nextTrades = persisted.createdTrade
          ? [persisted.createdTrade, ...tradesRef.current].slice(0, 50)
          : tradesRef.current;

        setDecisionLogs(nextLogs);
        setPortfolio(persisted.updatedPortfolio);
        setEmployees((prev) =>
          prev.map((e) =>
            e.hired && e.active
              ? { ...e, decisionsCount: e.decisionsCount + 1 }
              : e
          )
        );
        if (persisted.createdTrade) {
          setTrades(nextTrades);
        }

        pushStateToCloudWorker({
          portfolio: persisted.updatedPortfolio,
          trades: nextTrades,
          decisionLogs: nextLogs,
        });

        if (persisted.createdTrade) {
          if (persisted.createdTrade.status === 'open') {
            if (persisted.createdTrade.market === 'stocks') {
              const token = await getIdToken();
              if (token) {
                fetch('/api/exchange/alpaca/order', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    action: 'open',
                    symbol: persisted.createdTrade.symbol,
                    side: persisted.createdTrade.side,
                    quantity: persisted.createdTrade.quantity,
                    stopLoss: persisted.createdTrade.stopLoss,
                    takeProfit: persisted.createdTrade.takeProfit,
                  }),
                }).catch(() => {});
              }
            } else if (persisted.createdTrade.market === 'crypto') {
              const token = await getIdToken();
              if (token) {
                fetch('/api/exchange/binance/order', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    action: 'open',
                    symbol: persisted.createdTrade.symbol,
                    side: persisted.createdTrade.side,
                    quantity: persisted.createdTrade.quantity,
                  }),
                }).catch(() => {});
              }
            }
            pushToast(
              `نفّذ الفريق صفقة ${
                persisted.createdTrade.side === 'BUY' ? 'شراء' : 'بيع'
              } على ${symbol} بسعر فعلي $${persisted.createdTrade.entryPrice} (شامل الفارق والانزلاق)`,
              'success'
            );
          } else {
            pushToast(
              `أوقف جدار المخاطر صفقة ${symbol}: ${evaluation.riskFirewall.reason}`,
              'warn'
            );
          }
        } else {
          pushToast(
            `انتهى اجتماع الفريق حول ${symbol}: توصية بالانتظار والمراقبة.`,
            'info'
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء تشغيل لجنة الذكاء الاصطناعي.';
        setCommitteeError(msg);
        pushToast(msg, 'warn');
      } finally {
        clearTimeout(stageTimer);
        setEvaluatingSymbol(null);
        setEvaluationStage('');
        evaluationLockRef.current = false;
      }
    },
    [ownerUid, pushToast, pushStateToCloudWorker, getIdToken]
  );

  // Full Autonomous Auto-Pilot Loop (when dashboard tab is open)
  const autoPilotActive = Boolean(
    portfolio?.autoPilotEnabled && !portfolio?.emergencyStopActive
  );

  useEffect(() => {
    if (!autoPilotActive || !ownerUid) return;

    const pickNextSymbolAndRun = () => {
      const p = portfolioRef.current;
      const r = riskPolicyRef.current;
      if (!p || !r || !p.autoPilotEnabled || p.emergencyStopActive) return;
      if (evaluationLockRef.current) return;

      const openSymbols = new Set(openTradesRef.current.map((t) => t.symbol));
      const candidates = p.selectedWatchlist.filter((sym) => !openSymbols.has(sym));
      if (candidates.length === 0) return;

      const chosen =
        candidates[autoPilotCursorRef.current % candidates.length];
      autoPilotCursorRef.current += 1;
      runCommitteeForSymbol(chosen);
    };

    const initialTimer = setTimeout(pickNextSymbolAndRun, 3500);
    const interval = setInterval(pickNextSymbolAndRun, 45000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [autoPilotActive, ownerUid, runCommitteeForSymbol]);

  // Periodic Telegram Summary Report Timer (default: every 30 minutes)
  const reportIntervalHours = workerSettings.reportIntervalHours;
  useEffect(() => {
    if (!autoPilotActive || !ownerUid) return;
    const intervalMs = Math.max(15 * 60 * 1000, reportIntervalHours * 3600 * 1000);

    const sendPeriodicSummary = async () => {
      const p = portfolioRef.current;
      if (!p) return;
      const token = await getIdToken();
      if (!token) return;
      fetch('/api/worker/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          portfolio: p,
          trades: tradesRef.current,
          strictLiveOnly: workerSettingsRef.current.strictLiveOnly,
        }),
      }).catch(() => {});
    };

    const reportTimer = setInterval(() => {
      void sendPeriodicSummary();
    }, intervalMs);

    return () => clearInterval(reportTimer);
  }, [autoPilotActive, ownerUid, reportIntervalHours, getIdToken]);

  const handleToggleAutoPilot = async () => {
    if (!ownerUid || !portfolio) return;
    if (portfolio.emergencyStopActive) {
      pushToast(
        'لا يمكن تشغيل الطيار الآلي أثناء تفعيل إيقاف الطوارئ. قم بإلغاء حالة الطوارئ أولاً.',
        'warn'
      );
      return;
    }
    const nextVal = !portfolio.autoPilotEnabled;
    const nextPortfolio = { ...portfolio, autoPilotEnabled: nextVal };
    setPortfolio(nextPortfolio);
    await updatePortfolioControls(ownerUid, { autoPilotEnabled: nextVal });
    pushStateToCloudWorker({ portfolio: nextPortfolio });
    pushToast(
      nextVal
        ? 'تم تفعيل الطيار الآلي: يعمل الفريق الآن في اللوحة وفي العامل الخلفي 24/7.'
        : 'تم إيقاف الطيار الآلي مؤقتاً (تبقى الصفقات المفتوحة تحت حماية الوقف والهدف).',
      nextVal ? 'success' : 'info'
    );
  };

  const handleStartWorkingNow = async () => {
    if (!ownerUid || !portfolio || !riskPolicy) return;
    if (portfolio.emergencyStopActive) {
      pushToast(
        'لا يمكن بدء العمل أثناء تفعيل إيقاف الطوارئ. قم بإلغاء حالة الطوارئ أولاً.',
        'warn'
      );
      return;
    }

    setStartingNow(true);
    try {
      const supportedSet = new Set(SUPPORTED_ASSETS.map((a) => a.symbol));
      const cleanWatchlist = portfolio.selectedWatchlist.filter((s) =>
        supportedSet.has(s)
      );
      const finalWatchlist =
        cleanWatchlist.length > 0 ? cleanWatchlist : [...DEFAULT_WATCHLIST];

      const nextPortfolio: PortfolioData = {
        ...portfolio,
        autoPilotEnabled: true,
        selectedWatchlist: finalWatchlist,
      };
      setPortfolio(nextPortfolio);
      portfolioRef.current = nextPortfolio;

      await updatePortfolioControls(ownerUid, {
        autoPilotEnabled: true,
        selectedWatchlist: finalWatchlist,
      });

      await pushStateToCloudWorker({
        portfolio: nextPortfolio,
        riskPolicy,
        employees,
        trades,
        decisionLogs,
      });

      // Pick best immediate live symbol (prefer live 24/7 Binance crypto or live stock not already open)
      const openSymbols = new Set(openTradesRef.current.map((t) => t.symbol));
      const snapMap = new Map(snapshots.map((s) => [s.symbol, s]));
      const liveCandidate =
        finalWatchlist.find(
          (sym) => !openSymbols.has(sym) && snapMap.get(sym)?.feedStatus === 'live'
        ) ||
        finalWatchlist.find((sym) => !openSymbols.has(sym)) ||
        finalWatchlist[0] ||
        'BTC/USDT';

      pushToast(
        `بدأ «وكيل» العمل الآن على Binance وAlpaca — جارٍ إطلاق أول دورة تحليل وتنفيذ حية على ${liveCandidate}.`,
        'success'
      );

      // Run immediate committee evaluation for the selected live asset
      await runCommitteeForSymbol(liveCandidate);

      // Trigger immediate server worker tick so 24/7 cloud state updates right away
      const token = await getIdToken();
      if (token) {
        await fetch('/api/worker/tick', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
        await fetchCloudWorkerStatus();
      }
    } finally {
      setStartingNow(false);
    }
  };

  const handleToggleEmergencyStop = async (active: boolean) => {
    if (!ownerUid || !portfolio) return;
    const nextPortfolio: PortfolioData = {
      ...portfolio,
      emergencyStopActive: active,
      autoPilotEnabled: active ? false : portfolio.autoPilotEnabled,
    };
    setPortfolio(nextPortfolio);
    await updatePortfolioControls(ownerUid, {
      emergencyStopActive: active,
      ...(active ? { autoPilotEnabled: false } : {}),
    });
    pushStateToCloudWorker({ portfolio: nextPortfolio });
    pushToast(
      active
        ? 'تم تفعيل إيقاف الطوارئ الفوري وإيقاف الطيار الآلي بالكامل.'
        : 'تم إلغاء حالة الطوارئ بنجاح.',
      active ? 'warn' : 'success'
    );
  };

  const handleCloseTrade = async (trade: TradeRecord, reason: string) => {
    if (!ownerUid || !portfolio) return;
    const snap = snapshots.find((s) => s.symbol === trade.symbol);
    if (workerSettings.strictLiveOnly && snap && snap.feedStatus !== 'live') {
      pushToast(
        'السوق مغلق حالياً ولا يتوفر سعر حي موثّق — يمكنك إيقاف خيار «السعر الحي فقط» مؤقتاً من لوحة التشغيل 24/7 إذا أردت الإغلاق المرجعي.',
        'warn'
      );
      return;
    }

    setClosingTradeId(trade.id);
    try {
      const exitPrice = snap?.price ?? trade.currentPrice;
      const { closedTrade, updatedPortfolio, totalFrictionCost } =
        await closeOpenTrade({
          uid: ownerUid,
          trade,
          exitPrice,
          closeReason: reason,
          portfolio,
          isStopLoss: false,
          decimals: snap?.decimals ?? 4,
        });
      const nextTrades = trades.map((item) =>
        item.id === closedTrade.id ? closedTrade : item
      );
      setTrades(nextTrades);
      setPortfolio(updatedPortfolio);
      if (closedTrade.market === 'stocks') {
        const token = await getIdToken();
        if (token) {
          fetch('/api/exchange/alpaca/order', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action: 'close',
              symbol: closedTrade.symbol,
            }),
          }).catch(() => {});
        }
      } else if (closedTrade.market === 'crypto') {
        const token = await getIdToken();
        if (token) {
          fetch('/api/exchange/binance/order', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action: 'close',
              symbol: closedTrade.symbol,
              side: closedTrade.side,
              quantity: closedTrade.quantity,
            }),
          }).catch(() => {});
        }
      }
      pushStateToCloudWorker({
        portfolio: updatedPortfolio,
        trades: nextTrades,
      });
      pushToast(
        `أُغلقت صفقة ${closedTrade.symbol} بصافي ${
          closedTrade.realizedPnl >= 0 ? '+' : '-'
        }$${Math.abs(closedTrade.realizedPnl).toFixed(
          2
        )} (بعد خصم عمولات واحتكاك $${totalFrictionCost.toFixed(2)})`,
        closedTrade.realizedPnl >= 0 ? 'success' : 'warn'
      );
    } finally {
      setClosingTradeId(null);
    }
  };

  const handleLiquidateAll = async () => {
    if (!ownerUid || !portfolio || openTrades.length === 0) return;
    setLiquidating(true);
    try {
      let runningPortfolio = portfolio;
      const closedMap = new Map<string, TradeRecord>();
      for (const trade of openTrades) {
        const snap = snapshots.find((s) => s.symbol === trade.symbol);
        const exitPrice = snap?.price ?? trade.currentPrice;
        const res = await closeOpenTrade({
          uid: ownerUid,
          trade,
          exitPrice,
          closeReason: 'تصفية طوارئ جماعية بسعر السوق',
          portfolio: runningPortfolio,
          isStopLoss: true,
          decimals: snap?.decimals ?? 4,
        });
        runningPortfolio = res.updatedPortfolio;
        closedMap.set(res.closedTrade.id, res.closedTrade);
      }
      const nextTrades = trades.map((t) => closedMap.get(t.id) || t);
      setTrades(nextTrades);
      setPortfolio(runningPortfolio);
      pushStateToCloudWorker({
        portfolio: runningPortfolio,
        trades: nextTrades,
      });
      pushToast(
        'تمت تصفية جميع الصفقات المفتوحة واحتساب صافي النتيجة بعد العمولات والانزلاق.',
        'warn'
      );
    } finally {
      setLiquidating(false);
    }
  };

  const handleToggleWatchlist = async (symbol: string) => {
    if (!ownerUid || !portfolio) return;
    const exists = portfolio.selectedWatchlist.includes(symbol);
    const nextList = exists
      ? portfolio.selectedWatchlist.filter((s) => s !== symbol)
      : [...portfolio.selectedWatchlist, symbol].slice(0, 20);
    if (nextList.length === 0) {
      pushToast('يجب إبقاء أصل واحد على الأقل في قائمة المراقبة.', 'warn');
      return;
    }
    const nextPortfolio = { ...portfolio, selectedWatchlist: nextList };
    setPortfolio(nextPortfolio);
    await updatePortfolioControls(ownerUid, { selectedWatchlist: nextList });
    pushStateToCloudWorker({ portfolio: nextPortfolio });
  };

  const handleSaveEmployee = async (emp: AIEmployeeData) => {
    await saveAIEmployee(emp);
    const nextEmps = employees.map((e) => (e.id === emp.id ? emp : e));
    setEmployees(nextEmps);
    pushStateToCloudWorker({ employees: nextEmps });
    pushToast(`تم تحديث إعدادات وتوجيهات ${emp.name} بنجاح.`, 'success');
  };

  const handleSaveRiskPolicy = async (
    nextPolicy: Omit<RiskPolicyData, 'ownerId'>
  ) => {
    if (!ownerUid) return;
    await saveRiskPolicy(ownerUid, nextPolicy);
    const fullPolicy: RiskPolicyData = { ownerId: ownerUid, ...nextPolicy };
    setRiskPolicy(fullPolicy);
    pushStateToCloudWorker({ riskPolicy: fullPolicy });
    pushToast('تم حفظ وتفعيل قواعد جدار المخاطر الصارمة.', 'success');
  };

  // Cloud Worker Actions
  const handleUpdateWorkerSettings = async (next: Partial<CloudWorkerConfig>) => {
    const merged = { ...workerSettings, ...next };
    setWorkerSettings(merged);
    await pushStateToCloudWorker({ workerSettings: merged });
    pushToast('تم حفظ إعدادات التشغيل السحابي والواقعية.', 'success');
  };

  const handleRunWorkerTickNow = async () => {
    if (!ownerUid) return;
    setRunningWorkerTick(true);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch('/api/worker/tick', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تشغيل الدورة الخادمية.');
      }
      pushToast(`اكتملت الدورة الخادمية: ${data.summary}`, 'success');
      await fetchCloudWorkerStatus();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'تعذر تشغيل الدورة الخادمية.',
        'warn'
      );
    } finally {
      setRunningWorkerTick(false);
    }
  };

  const handleSyncPendingToFirebase = async () => {
    if (!ownerUid || !workerStatus) return;
    setSyncingPending(true);
    try {
      const existingIds = new Set(trades.map((t) => t.id));
      const { flushedLogIds, flushedTradeIds } =
        await syncPendingWorkerRecordsToFirestore({
          uid: ownerUid,
          pendingLogs: workerStatus.pendingLogs,
          pendingTrades: workerStatus.pendingTrades,
          workerPortfolio: workerStatus.workerPortfolio,
          existingTradeIds: existingIds,
        });
      const refreshed = await loadOrBootstrapWorkspace(ownerUid);
      setPortfolio(refreshed.portfolio);
      setTrades(refreshed.trades);
      setDecisionLogs(refreshed.decisionLogs);
      await pushStateToCloudWorker({
        portfolio: refreshed.portfolio,
        trades: refreshed.trades,
        decisionLogs: refreshed.decisionLogs,
        flushPendingIds: {
          logIds: flushedLogIds,
          tradeIds: flushedTradeIds,
        },
      });
      pushToast(
        `تمت مزامنة ${flushedTradeIds.length} صفقات و${flushedLogIds.length} قرارات إلى Firebase بنجاح.`,
        'success'
      );
    } finally {
      setSyncingPending(false);
    }
  };

  const handleSendTelegramReport = async () => {
    if (!ownerUid || !portfolio) return;
    setSendingTelegramReport(true);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch('/api/worker/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          portfolio,
          trades,
          strictLiveOnly: workerSettings.strictLiveOnly,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إرسال التقرير إلى تيليجرام.');
      }
      pushToast('تم إرسال تقرير الأداء الواقعي إلى تيليجرام بنجاح.', 'success');
      await fetchCloudWorkerStatus();
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : 'تعذر إرسال التقرير إلى تيليجرام.',
        'warn'
      );
    } finally {
      setSendingTelegramReport(false);
    }
  };

  // Auth loading state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#090D16] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
          <span>جارٍ تهيئة منصة وكيل...</span>
        </div>
      </div>
    );
  }

  // Signed-out institutional entry landing
  if (!user) {
    return (
      <AuthLanding
        snapshots={snapshots}
        signingIn={signingIn}
        authError={authError}
        onSignIn={signInWithGoogle}
      />
    );
  }

  // Private Single-Owner Lockdown Screen
  if (!isAuthorizedOwner) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111827] border border-rose-800/70 rounded-lg p-6 space-y-4 text-center">
          <div className="w-12 h-12 rounded-md bg-rose-950/70 border border-rose-800/80 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-rose-400" />
          </div>
          <h1 className="text-lg font-bold text-white">
            وصول محصور بالمالك الشخصي فقط
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            هذه النسخة من منصة «وكيل» خاصة ومقفلة بالكامل لحساب المالك الموثّق (
            <span className="font-mono text-slate-200" dir="ltr">
              {PRIVATE_OWNER_EMAIL}
            </span>
            ). الحساب الحالي{' '}
            <span className="font-mono text-rose-300" dir="ltr">
              {user.email || 'غير معروف'}
            </span>{' '}
            غير مصرح له بالدخول أو قراءة أي بيانات.
          </p>
          <button
            type="button"
            onClick={logOut}
            className="w-full py-2.5 px-4 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-md transition-colors cursor-pointer"
          >
            تسجيل الخروج والتبديل إلى الحساب المصرح به
          </button>
          <Link
            href="/"
            className="block w-full py-2.5 px-4 text-xs font-medium text-slate-300 hover:text-white border border-slate-800 rounded-md transition-colors"
          >
            العودة إلى الواجهة العامة
          </Link>
        </div>
      </div>
    );
  }

  // Workspace loading state
  if (loadingWorkspace || !portfolio || !riskPolicy) {
    return (
      <div className="min-h-screen bg-[#090D16] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
          <span>جارٍ تحميل المحفظة وفريق الذكاء الاصطناعي...</span>
        </div>
      </div>
    );
  }

  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'لوحة القيادة';

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex">
      {/* Desktop Right Sidebar (RTL) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 border-l border-slate-800/90 bg-[#0B101C] flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800/90">
            <span className="text-xl font-bold tracking-tight text-white whitespace-nowrap">
              وكيل
            </span>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3 text-emerald-400" />
              <span>خاص</span>
            </span>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-md text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#162033] text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-sky-400' : 'text-slate-500'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Emergency Kill Switch, Public View Link, PWA Install & User Account */}
        <div className="p-4 border-t border-slate-800/90 space-y-3">
          <Link
            href="/"
            className="w-full px-3.5 py-2 rounded-md text-xs font-medium bg-[#111827] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>معاينة الواجهة العامة</span>
          </Link>
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() =>
              handleToggleEmergencyStop(!portfolio.emergencyStopActive)
            }
            className={`w-full px-3.5 py-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              portfolio.emergencyStopActive
                ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                : 'bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/80 text-rose-300'
            }`}
          >
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span>
              {portfolio.emergencyStopActive
                ? 'إلغاء إيقاف الطوارئ'
                : 'إيقاف الطوارئ الفوري'}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200 truncate">
                {user.displayName || 'المالك الشخصي'}
              </p>
              <p className="text-[11px] text-slate-500 truncate" dir="ltr">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={logOut}
              className="p-2 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800/50 transition-colors shrink-0 cursor-pointer"
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 bg-[#0B101C] border-l border-slate-800 h-full p-4 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="text-lg font-bold text-white">وكيل</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-md text-sm font-medium flex items-center gap-3 ${
                        active
                          ? 'bg-[#162033] text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-800">
              <Link
                href="/"
                className="w-full px-3 py-2 rounded-md text-xs font-medium bg-[#111827] border border-slate-800 text-slate-300 flex items-center justify-center gap-2"
              >
                <Eye className="w-3.5 h-3.5 text-sky-400" />
                <span>الواجهة العامة</span>
              </Link>
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={() =>
                  handleToggleEmergencyStop(!portfolio.emergencyStopActive)
                }
                className="w-full px-3 py-2 rounded-md text-xs font-semibold bg-rose-950/70 border border-rose-800 text-rose-300"
              >
                {portfolio.emergencyStopActive
                  ? 'إلغاء إيقاف الطوارئ'
                  : 'إيقاف الطوارئ الفوري'}
              </button>
              <button
                type="button"
                onClick={logOut}
                className="w-full px-3 py-2 rounded-md text-xs text-slate-400 hover:text-white border border-slate-800"
              >
                تسجيل الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Bar */}
        <header className="h-16 px-4 sm:px-6 border-b border-slate-800/90 bg-[#090D16] flex items-center justify-between gap-6 sticky top-0 z-30">
          {/* Zone 1: Contextual Breadcrumb / Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-400 hover:text-white rounded-md"
              aria-label="القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-white whitespace-nowrap truncate">
              {activeNavLabel}
            </h1>
          </div>

          {/* Zone 2: Quiet Live Operating Context (No Pills / No Pulsing Dots) */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
            <span
              className={
                portfolio.emergencyStopActive
                  ? 'text-rose-400 font-medium'
                  : autoPilotActive
                  ? 'text-emerald-400 font-medium'
                  : 'text-slate-300'
              }
            >
              {portfolio.emergencyStopActive
                ? 'حالة الطوارئ مفعلة'
                : autoPilotActive
                ? 'الطيار الآلي يعمل 24/7'
                : 'التنفيذ التلقائي في وضع الاستعداد'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              {workerSettings.strictLiveOnly
                ? 'بوابة السعر الحي فقط مفعّلة'
                : 'وضع مرن'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              {employees.filter((e) => e.hired && e.active).length}/3 موظفين
              نشطين
            </span>
          </div>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleToggleAutoPilot}
              disabled={portfolio.emergencyStopActive}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                autoPilotActive
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-sky-600 hover:bg-sky-500 text-white'
              }`}
            >
              {autoPilotActive ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>إيقاف الطيار الآلي</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>تشغيل الطيار الآلي</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Non-blocking Toast Banner */}
        {toast && (
          <div className="px-4 sm:px-6 pt-4">
            <div
              className={`px-4 py-3 rounded-md border text-xs flex items-center justify-between gap-4 ${
                toast.tone === 'success'
                  ? 'bg-emerald-950/50 border-emerald-800/80 text-emerald-200'
                  : toast.tone === 'warn'
                  ? 'bg-amber-950/50 border-amber-800/80 text-amber-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="إغلاق التنبيه"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              portfolio={portfolio}
              riskPolicy={riskPolicy}
              employees={employees}
              snapshots={snapshots}
              workerStatus={workerStatus}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              timeframe={chartTimeframe}
              onChangeTimeframe={setChartTimeframe}
              openTrades={openTrades}
              allTrades={trades}
              strictLiveOnly={workerSettings.strictLiveOnly}
              latestLog={decisionLogs[0] || null}
              recentLogs={decisionLogs}
              liveEvaluation={liveEvaluation}
              evaluatingSymbol={evaluatingSymbol}
              evaluationStage={evaluationStage}
              committeeError={committeeError}
              closingTradeId={closingTradeId}
              startingNow={startingNow}
              onStartWorkingNow={handleStartWorkingNow}
              onOpenCloudSettings={() => setActiveTab('cloud')}
              onRunCommittee={runCommitteeForSymbol}
              onCloseTrade={handleCloseTrade}
              onRefreshMarket={fetchMarketData}
              refreshingMarket={refreshingMarket}
              onInspectLog={(log) => {
                setSelectedLog(log);
                setActiveTab('journal');
              }}
            />
          )}

          {activeTab === 'team' && (
            <AITeamView
              employees={employees}
              snapshots={snapshots}
              evaluatingSymbol={evaluatingSymbol}
              onSaveEmployee={handleSaveEmployee}
              onRunCommittee={(sym) => {
                setActiveTab('dashboard');
                runCommitteeForSymbol(sym);
              }}
            />
          )}

          {activeTab === 'markets' && (
            <MarketsView
              snapshots={snapshots}
              connectors={connectors}
              watchlist={portfolio.selectedWatchlist}
              evaluatingSymbol={evaluatingSymbol}
              onToggleWatchlist={handleToggleWatchlist}
              onRunCommittee={(sym) => {
                setActiveTab('dashboard');
                runCommitteeForSymbol(sym);
              }}
              onSelectSymbolAndView={(sym) => {
                setSelectedSymbol(sym);
                setActiveTab('dashboard');
              }}
            />
          )}

          {activeTab === 'risk' && (
            <RiskFirewallView
              policy={riskPolicy}
              portfolio={portfolio}
              openTradesCount={openTrades.length}
              onSavePolicy={handleSaveRiskPolicy}
              onToggleEmergencyStop={handleToggleEmergencyStop}
              onLiquidateAllOpen={handleLiquidateAll}
              liquidating={liquidating}
            />
          )}

          {activeTab === 'cloud' && (
            <CloudAutomationView
              status={workerStatus}
              portfolio={portfolio}
              trades={trades}
              workerSettings={workerSettings}
              loadingStatus={loadingWorkerStatus}
              runningTick={runningWorkerTick}
              sendingReport={sendingTelegramReport}
              syncingPending={syncingPending}
              onRefreshStatus={fetchCloudWorkerStatus}
              onRunTickNow={handleRunWorkerTickNow}
              onSendTelegramReport={handleSendTelegramReport}
              onSyncPendingToFirebase={handleSyncPendingToFirebase}
              onUpdateWorkerSettings={handleUpdateWorkerSettings}
            />
          )}

          {activeTab === 'journal' && (
            <AuditJournalView
              trades={trades}
              decisionLogs={decisionLogs}
              selectedLog={selectedLog}
              onSelectLog={setSelectedLog}
            />
          )}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
