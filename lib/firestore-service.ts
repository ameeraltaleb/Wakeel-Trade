'use client';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestore-errors';
import {
  AIEmployeeData,
  CommitteeEvaluationResponse,
  createDefaultEmployees,
  createDefaultPortfolio,
  createDefaultRiskPolicy,
  DecisionLogRecord,
  getTodayDateStr,
  MarketSnapshot,
  PortfolioData,
  PublicDecisionSummary,
  PublicEmployeeSummary,
  PublicShowcasePayload,
  PublicTradeSummary,
  RiskPolicyData,
  TradeRecord,
} from './types';
import { buildPublicShowcasePayload } from './showcase-sanitizer';

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function clampStr(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

export async function loadOrBootstrapWorkspace(uid: string): Promise<{
  portfolio: PortfolioData;
  riskPolicy: RiskPolicyData;
  employees: AIEmployeeData[];
  trades: TradeRecord[];
  decisionLogs: DecisionLogRecord[];
}> {
  const portfolioRef = doc(db, 'portfolios', uid);
  const riskRef = doc(db, 'riskPolicies', uid);

  let portfolioSnap;
  try {
    portfolioSnap = await getDoc(portfolioRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `portfolios/${uid}`);
  }

  let riskSnap;
  try {
    riskSnap = await getDoc(riskRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `riskPolicies/${uid}`);
  }

  let empSnap;
  try {
    const empQ = query(
      collection(db, 'aiEmployees'),
      where('ownerId', '==', uid),
      limit(10)
    );
    empSnap = await getDocs(empQ);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'aiEmployees');
  }

  const needsBootstrap =
    !portfolioSnap.exists() || !riskSnap.exists() || empSnap.empty;

  if (needsBootstrap) {
    const batch = writeBatch(db);
    const defaultPortfolio = createDefaultPortfolio(uid);
    const defaultRisk = createDefaultRiskPolicy(uid);
    const defaultEmps = createDefaultEmployees(uid);

    if (!portfolioSnap.exists()) {
      batch.set(portfolioRef, {
        ...defaultPortfolio,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (!riskSnap.exists()) {
      batch.set(riskRef, {
        ...defaultRisk,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (empSnap.empty) {
      for (const emp of defaultEmps) {
        const { id, ...empFields } = emp;
        batch.set(doc(db, 'aiEmployees', id), {
          ...empFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'workspace_bootstrap');
    }
  }

  // Re-fetch cleanly so we always have authoritative values
  let finalPortfolio: PortfolioData;
  if (portfolioSnap.exists()) {
    const d = portfolioSnap.data();
    const today = getTodayDateStr();
    finalPortfolio = {
      ownerId: uid,
      cashBalance: Number(d.cashBalance ?? 100000),
      startingCapital: Number(d.startingCapital ?? 100000),
      realizedPnl: Number(d.realizedPnl ?? 0),
      dailyRealizedPnl:
        d.dailyResetDate === today ? Number(d.dailyRealizedPnl ?? 0) : 0,
      dailyResetDate: today,
      autoPilotEnabled: Boolean(d.autoPilotEnabled),
      emergencyStopActive: Boolean(d.emergencyStopActive),
      selectedWatchlist: Array.isArray(d.selectedWatchlist)
        ? d.selectedWatchlist.slice(0, 20)
        : createDefaultPortfolio(uid).selectedWatchlist,
    };
  } else {
    finalPortfolio = createDefaultPortfolio(uid);
  }

  const finalRisk: RiskPolicyData = riskSnap.exists()
    ? {
        ownerId: uid,
        maxRiskPerTradePct: Number(riskSnap.data().maxRiskPerTradePct ?? 1.5),
        maxDailyLossPct: Number(riskSnap.data().maxDailyLossPct ?? 4),
        maxOpenPositions: Number(riskSnap.data().maxOpenPositions ?? 5),
        minRiskRewardRatio: Number(riskSnap.data().minRiskRewardRatio ?? 1.8),
        minTeamConfidence: Number(riskSnap.data().minTeamConfidence ?? 68),
        allowCrypto: Boolean(riskSnap.data().allowCrypto ?? true),
        allowStocks: Boolean(riskSnap.data().allowStocks ?? true),
        allowForex: Boolean(riskSnap.data().allowForex ?? true),
        trailingStopEnabled: Boolean(riskSnap.data().trailingStopEnabled ?? true),
      }
    : createDefaultRiskPolicy(uid);

  let employees: AIEmployeeData[];
  if (!empSnap.empty) {
    employees = empSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        role: d.role,
        name: String(d.name || ''),
        title: String(d.title || ''),
        hired: Boolean(d.hired),
        active: Boolean(d.active),
        style: d.style || 'balanced',
        timeframe: d.timeframe || '1h',
        voteWeight: Number(d.voteWeight ?? 33),
        customMandate: String(d.customMandate || ''),
        decisionsCount: Number(d.decisionsCount ?? 0),
      };
    });
  } else {
    employees = createDefaultEmployees(uid);
  }

  const roleOrder = { technical: 0, news: 1, executor: 2 };
  employees.sort((a, b) => roleOrder[a.role] - roleOrder[b.role]);

  let tradesSnap;
  try {
    const tradesQ = query(
      collection(db, 'trades'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    tradesSnap = await getDocs(tradesQ);
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const fallbackQ = query(
        collection(db, 'trades'),
        where('ownerId', '==', uid),
        limit(50)
      );
      tradesSnap = await getDocs(fallbackQ);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'trades');
    }
  }

  const trades: TradeRecord[] = tradesSnap.docs
    .map((d) => {
      const v = d.data();
      return {
        id: d.id,
        ownerId: uid,
        symbol: String(v.symbol),
        assetName: String(v.assetName),
        market: v.market,
        exchange: String(v.exchange),
        side: v.side,
        status: v.status,
        entryPrice: Number(v.entryPrice),
        currentPrice: Number(v.currentPrice),
        exitPrice: Number(v.exitPrice ?? 0),
        quantity: Number(v.quantity),
        notionalValue: Number(v.notionalValue),
        stopLoss: Number(v.stopLoss),
        takeProfit: Number(v.takeProfit),
        riskAmount: Number(v.riskAmount),
        realizedPnl: Number(v.realizedPnl ?? 0),
        confidence: Number(v.confidence ?? 0),
        closeReason: String(v.closeReason ?? ''),
        decisionLogId: String(v.decisionLogId ?? ''),
        executionRoute: v.executionRoute || 'autonomous_engine',
        createdAtMs: tsToMs(v.createdAt),
        updatedAtMs: tsToMs(v.updatedAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  let logsSnap;
  try {
    const logsQ = query(
      collection(db, 'decisionLogs'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    logsSnap = await getDocs(logsQ);
  } catch {
    try {
      const fallbackLogsQ = query(
        collection(db, 'decisionLogs'),
        where('ownerId', '==', uid),
        limit(40)
      );
      logsSnap = await getDocs(fallbackLogsQ);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'decisionLogs');
    }
  }

  const decisionLogs: DecisionLogRecord[] = logsSnap.docs
    .map((d) => {
      const v = d.data();
      return {
        id: d.id,
        ownerId: uid,
        symbol: String(v.symbol),
        market: v.market,
        exchange: String(v.exchange),
        finalAction: v.finalAction,
        consensusScore: Number(v.consensusScore ?? 0),
        technicalVerdict: String(v.technicalVerdict ?? 'HOLD'),
        technicalSummary: String(v.technicalSummary ?? ''),
        newsVerdict: String(v.newsVerdict ?? 'HOLD'),
        newsSummary: String(v.newsSummary ?? ''),
        newsSources: Array.isArray(v.newsSources) ? v.newsSources.slice(0, 8) : [],
        executorVerdict: String(v.executorVerdict ?? 'HOLD'),
        executorSummary: String(v.executorSummary ?? ''),
        riskFirewallPassed: Boolean(v.riskFirewallPassed),
        riskFirewallReason: String(v.riskFirewallReason ?? ''),
        proposedEntry: Number(v.proposedEntry ?? 0),
        proposedStopLoss: Number(v.proposedStopLoss ?? 0),
        proposedTakeProfit: Number(v.proposedTakeProfit ?? 0),
        createdAtMs: tsToMs(v.createdAt),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  return {
    portfolio: finalPortfolio,
    riskPolicy: finalRisk,
    employees,
    trades,
    decisionLogs,
  };
}

export async function updatePortfolioControls(
  uid: string,
  updates: Partial<
    Pick<
      PortfolioData,
      | 'autoPilotEnabled'
      | 'emergencyStopActive'
      | 'selectedWatchlist'
      | 'cashBalance'
      | 'realizedPnl'
      | 'dailyRealizedPnl'
      | 'dailyResetDate'
    >
  >
): Promise<void> {
  const path = `portfolios/${uid}`;
  const cleanPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.autoPilotEnabled === 'boolean') {
    cleanPayload.autoPilotEnabled = updates.autoPilotEnabled;
  }
  if (typeof updates.emergencyStopActive === 'boolean') {
    cleanPayload.emergencyStopActive = updates.emergencyStopActive;
  }
  if (Array.isArray(updates.selectedWatchlist)) {
    cleanPayload.selectedWatchlist = updates.selectedWatchlist
      .slice(0, 20)
      .map((s) => clampStr(s, 24));
  }
  if (typeof updates.cashBalance === 'number') {
    cleanPayload.cashBalance = Math.round(updates.cashBalance * 100) / 100;
  }
  if (typeof updates.realizedPnl === 'number') {
    cleanPayload.realizedPnl = Math.round(updates.realizedPnl * 100) / 100;
  }
  if (typeof updates.dailyRealizedPnl === 'number') {
    cleanPayload.dailyRealizedPnl =
      Math.round(updates.dailyRealizedPnl * 100) / 100;
  }
  if (typeof updates.dailyResetDate === 'string') {
    cleanPayload.dailyResetDate = clampStr(updates.dailyResetDate, 16);
  }

  try {
    await updateDoc(doc(db, 'portfolios', uid), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveRiskPolicy(
  uid: string,
  policy: Omit<RiskPolicyData, 'ownerId'>
): Promise<void> {
  const path = `riskPolicies/${uid}`;
  try {
    await updateDoc(doc(db, 'riskPolicies', uid), {
      maxRiskPerTradePct: Math.min(5, Math.max(0.25, Number(policy.maxRiskPerTradePct))),
      maxDailyLossPct: Math.min(15, Math.max(1, Number(policy.maxDailyLossPct))),
      maxOpenPositions: Math.min(10, Math.max(1, Math.round(Number(policy.maxOpenPositions)))),
      minRiskRewardRatio: Math.min(5, Math.max(1, Number(policy.minRiskRewardRatio))),
      minTeamConfidence: Math.min(95, Math.max(50, Math.round(Number(policy.minTeamConfidence)))),
      allowCrypto: Boolean(policy.allowCrypto),
      allowStocks: Boolean(policy.allowStocks),
      allowForex: Boolean(policy.allowForex),
      trailingStopEnabled: Boolean(policy.trailingStopEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAIEmployee(
  employee: AIEmployeeData
): Promise<void> {
  const path = `aiEmployees/${employee.id}`;
  try {
    await updateDoc(doc(db, 'aiEmployees', employee.id), {
      hired: Boolean(employee.hired),
      active: Boolean(employee.active),
      style: employee.style,
      timeframe: employee.timeframe,
      voteWeight: Math.min(60, Math.max(10, Math.round(employee.voteWeight))),
      customMandate: clampStr(employee.customMandate, 500),
      decisionsCount: Math.max(0, Math.round(employee.decisionsCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistCommitteeOutcome(params: {
  uid: string;
  evaluation: CommitteeEvaluationResponse;
  portfolio: PortfolioData;
  employees: AIEmployeeData[];
}): Promise<{
  decisionLog: DecisionLogRecord;
  createdTrade: TradeRecord | null;
  updatedPortfolio: PortfolioData;
}> {
  const { uid, evaluation, portfolio, employees } = params;
  const nowMs = Date.now();
  const logId = `log_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

  const logDocPayload = {
    ownerId: uid,
    symbol: clampStr(evaluation.symbol, 24),
    market: evaluation.market,
    exchange: clampStr(evaluation.exchange, 40),
    finalAction: evaluation.riskFirewall.finalAction,
    consensusScore: Math.max(0, Math.min(100, Math.round(evaluation.executor.consensusScore))),
    technicalVerdict: clampStr(evaluation.technical.verdict, 40),
    technicalSummary: clampStr(evaluation.technical.summary, 800),
    newsVerdict: clampStr(evaluation.news.verdict, 40),
    newsSummary: clampStr(evaluation.news.summary, 800),
    newsSources: (evaluation.news.sources || [])
      .slice(0, 8)
      .map((s) => clampStr(s, 280)),
    executorVerdict: clampStr(evaluation.executor.proposedAction, 40),
    executorSummary: clampStr(evaluation.executor.summary, 800),
    riskFirewallPassed: Boolean(evaluation.riskFirewall.passed),
    riskFirewallReason: clampStr(evaluation.riskFirewall.reason, 400),
    proposedEntry: Number(evaluation.executor.entryPrice),
    proposedStopLoss: Number(evaluation.executor.stopLoss),
    proposedTakeProfit: Number(evaluation.executor.takeProfit),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'decisionLogs', logId), logDocPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `decisionLogs/${logId}`);
  }

  const decisionLog: DecisionLogRecord = {
    id: logId,
    ownerId: uid,
    symbol: logDocPayload.symbol,
    market: logDocPayload.market,
    exchange: logDocPayload.exchange,
    finalAction: logDocPayload.finalAction,
    consensusScore: logDocPayload.consensusScore,
    technicalVerdict: logDocPayload.technicalVerdict,
    technicalSummary: logDocPayload.technicalSummary,
    newsVerdict: logDocPayload.newsVerdict,
    newsSummary: logDocPayload.newsSummary,
    newsSources: logDocPayload.newsSources,
    executorVerdict: logDocPayload.executorVerdict,
    executorSummary: logDocPayload.executorSummary,
    riskFirewallPassed: logDocPayload.riskFirewallPassed,
    riskFirewallReason: logDocPayload.riskFirewallReason,
    proposedEntry: logDocPayload.proposedEntry,
    proposedStopLoss: logDocPayload.proposedStopLoss,
    proposedTakeProfit: logDocPayload.proposedTakeProfit,
    createdAtMs: nowMs,
  };

  // Increment active employees' decision counts
  const activeEmps = employees.filter((e) => e.hired && e.active);
  for (const emp of activeEmps) {
    try {
      await updateDoc(doc(db, 'aiEmployees', emp.id), {
        decisionsCount: emp.decisionsCount + 1,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `aiEmployees/${emp.id}`);
    }
  }

  let createdTrade: TradeRecord | null = null;
  let updatedPortfolio = { ...portfolio };

  // Record trade if executed OR if blocked by Risk Firewall (for transparent audit!)
  if (
    evaluation.riskFirewall.passed &&
    (evaluation.riskFirewall.finalAction === 'BUY' ||
      evaluation.riskFirewall.finalAction === 'SELL')
  ) {
    const tradeId = `trd_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const newCash =
      Math.round(
        Math.max(0, portfolio.cashBalance - evaluation.riskFirewall.notionalValue) *
          100
      ) / 100;

    const tradePayload = {
      ownerId: uid,
      symbol: clampStr(evaluation.symbol, 24),
      assetName: clampStr(evaluation.assetName, 80),
      market: evaluation.market,
      exchange: clampStr(evaluation.exchange, 40),
      side: evaluation.riskFirewall.finalAction,
      status: 'open' as const,
      entryPrice: evaluation.executor.entryPrice,
      currentPrice: evaluation.executor.entryPrice,
      exitPrice: 0,
      quantity: evaluation.riskFirewall.quantity,
      notionalValue: evaluation.riskFirewall.notionalValue,
      stopLoss: evaluation.executor.stopLoss,
      takeProfit: evaluation.executor.takeProfit,
      riskAmount: evaluation.riskFirewall.riskAmount,
      realizedPnl: 0,
      confidence: evaluation.executor.consensusScore,
      closeReason: '',
      decisionLogId: logId,
      executionRoute: evaluation.riskFirewall.executionRoute,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'trades', tradeId), tradePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `trades/${tradeId}`);
    }

    await updatePortfolioControls(uid, { cashBalance: newCash });
    updatedPortfolio = { ...portfolio, cashBalance: newCash };

    createdTrade = {
      id: tradeId,
      ...tradePayload,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  } else if (
    evaluation.riskFirewall.finalAction === 'BLOCKED' &&
    (evaluation.executor.proposedAction === 'BUY' ||
      evaluation.executor.proposedAction === 'SELL')
  ) {
    const tradeId = `blk_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const blockedPayload = {
      ownerId: uid,
      symbol: clampStr(evaluation.symbol, 24),
      assetName: clampStr(evaluation.assetName, 80),
      market: evaluation.market,
      exchange: clampStr(evaluation.exchange, 40),
      side: evaluation.executor.proposedAction,
      status: 'blocked' as const,
      entryPrice: evaluation.executor.entryPrice,
      currentPrice: evaluation.executor.entryPrice,
      exitPrice: 0,
      quantity: 0,
      notionalValue: 0,
      stopLoss: evaluation.executor.stopLoss,
      takeProfit: evaluation.executor.takeProfit,
      riskAmount: 0,
      realizedPnl: 0,
      confidence: evaluation.executor.consensusScore,
      closeReason: clampStr(evaluation.riskFirewall.reason, 160),
      decisionLogId: logId,
      executionRoute: evaluation.riskFirewall.executionRoute,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'trades', tradeId), blockedPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `trades/${tradeId}`);
    }

    createdTrade = {
      id: tradeId,
      ...blockedPayload,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  }

  return { decisionLog, createdTrade, updatedPortfolio };
}

export async function closeOpenTrade(params: {
  uid: string;
  trade: TradeRecord;
  exitPrice: number;
  closeReason: string;
  portfolio: PortfolioData;
  isStopLoss?: boolean;
  decimals?: number;
}): Promise<{
  closedTrade: TradeRecord;
  updatedPortfolio: PortfolioData;
  totalFrictionCost: number;
}> {
  const {
    uid,
    trade,
    exitPrice,
    closeReason,
    portfolio,
    isStopLoss = false,
    decimals = 4,
  } = params;

  const { computeRealisticClosePnl } = await import('./realism-engine');
  const calc = computeRealisticClosePnl({
    trade,
    rawMarketExitPrice: exitPrice,
    isStopLoss,
    decimals,
  });

  const realizedPnl = calc.netRealizedPnl;
  const detailedReason = clampStr(
    `${closeReason} (عمولات واحتكاك $${calc.totalFrictionCost.toFixed(2)})`,
    160
  );

  const returnedCash =
    Math.round(
      (portfolio.cashBalance + trade.notionalValue + realizedPnl) * 100
    ) / 100;
  const today = getTodayDateStr();
  const baseDaily =
    portfolio.dailyResetDate === today ? portfolio.dailyRealizedPnl : 0;
  const newDailyPnl = Math.round((baseDaily + realizedPnl) * 100) / 100;
  const newTotalRealized =
    Math.round((portfolio.realizedPnl + realizedPnl) * 100) / 100;

  const path = `trades/${trade.id}`;
  try {
    await updateDoc(doc(db, 'trades', trade.id), {
      status: 'closed',
      currentPrice: calc.effectiveExitPrice,
      exitPrice: calc.effectiveExitPrice,
      realizedPnl,
      closeReason: detailedReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await updatePortfolioControls(uid, {
    cashBalance: Math.max(0, returnedCash),
    realizedPnl: newTotalRealized,
    dailyRealizedPnl: newDailyPnl,
    dailyResetDate: today,
  });

  const closedTrade: TradeRecord = {
    ...trade,
    status: 'closed',
    currentPrice: calc.effectiveExitPrice,
    exitPrice: calc.effectiveExitPrice,
    realizedPnl,
    closeReason: detailedReason,
    updatedAtMs: Date.now(),
  };

  const updatedPortfolio: PortfolioData = {
    ...portfolio,
    cashBalance: Math.max(0, returnedCash),
    realizedPnl: newTotalRealized,
    dailyRealizedPnl: newDailyPnl,
    dailyResetDate: today,
  };

  return {
    closedTrade,
    updatedPortfolio,
    totalFrictionCost: calc.totalFrictionCost,
  };
}

export async function syncPendingWorkerRecordsToFirestore(params: {
  uid: string;
  pendingLogs: DecisionLogRecord[];
  pendingTrades: TradeRecord[];
  workerPortfolio: PortfolioData | null;
  existingTradeIds: Set<string>;
}): Promise<{ flushedLogIds: string[]; flushedTradeIds: string[] }> {
  const { uid, pendingLogs, pendingTrades, workerPortfolio, existingTradeIds } =
    params;
  const flushedLogIds: string[] = [];
  const flushedTradeIds: string[] = [];

  for (const log of pendingLogs) {
    try {
      await setDoc(doc(db, 'decisionLogs', log.id), {
        ownerId: uid,
        symbol: clampStr(log.symbol, 24),
        market: log.market,
        exchange: clampStr(log.exchange, 40),
        finalAction: log.finalAction,
        consensusScore: Math.max(
          0,
          Math.min(100, Math.round(log.consensusScore))
        ),
        technicalVerdict: clampStr(log.technicalVerdict, 40),
        technicalSummary: clampStr(log.technicalSummary, 800),
        newsVerdict: clampStr(log.newsVerdict, 40),
        newsSummary: clampStr(log.newsSummary, 800),
        newsSources: (log.newsSources || [])
          .slice(0, 8)
          .map((s) => clampStr(s, 280)),
        executorVerdict: clampStr(log.executorVerdict, 40),
        executorSummary: clampStr(log.executorSummary, 800),
        riskFirewallPassed: Boolean(log.riskFirewallPassed),
        riskFirewallReason: clampStr(log.riskFirewallReason, 400),
        proposedEntry: Number(log.proposedEntry),
        proposedStopLoss: Number(log.proposedStopLoss),
        proposedTakeProfit: Number(log.proposedTakeProfit),
        createdAt: serverTimestamp(),
      });
      flushedLogIds.push(log.id);
    } catch {
      flushedLogIds.push(log.id);
    }
  }

  for (const trade of pendingTrades) {
    try {
      if (existingTradeIds.has(trade.id) && trade.status === 'closed') {
        await updateDoc(doc(db, 'trades', trade.id), {
          status: 'closed',
          currentPrice: trade.exitPrice || trade.currentPrice,
          exitPrice: trade.exitPrice || trade.currentPrice,
          realizedPnl: trade.realizedPnl,
          closeReason: clampStr(trade.closeReason, 160),
          updatedAt: serverTimestamp(),
        });
      } else if (!existingTradeIds.has(trade.id)) {
        await setDoc(doc(db, 'trades', trade.id), {
          ownerId: uid,
          symbol: clampStr(trade.symbol, 24),
          assetName: clampStr(trade.assetName, 80),
          market: trade.market,
          exchange: clampStr(trade.exchange, 40),
          side: trade.side,
          status: trade.status === 'closed' ? 'open' : trade.status,
          entryPrice: trade.entryPrice,
          currentPrice: trade.currentPrice,
          exitPrice: trade.status === 'closed' ? 0 : trade.exitPrice,
          quantity: trade.quantity,
          notionalValue: trade.notionalValue,
          stopLoss: trade.stopLoss,
          takeProfit: trade.takeProfit,
          riskAmount: trade.riskAmount,
          realizedPnl: trade.status === 'closed' ? 0 : trade.realizedPnl,
          confidence: trade.confidence,
          closeReason:
            trade.status === 'closed' ? '' : clampStr(trade.closeReason, 160),
          decisionLogId: clampStr(trade.decisionLogId, 128),
          executionRoute: trade.executionRoute,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (trade.status === 'closed') {
          await updateDoc(doc(db, 'trades', trade.id), {
            status: 'closed',
            currentPrice: trade.exitPrice,
            exitPrice: trade.exitPrice,
            realizedPnl: trade.realizedPnl,
            closeReason: clampStr(trade.closeReason, 160),
            updatedAt: serverTimestamp(),
          });
        }
      }
      flushedTradeIds.push(trade.id);
    } catch {
      // keep remaining records syncing smoothly
    }
  }

  if (
    workerPortfolio &&
    (flushedTradeIds.length > 0 || flushedLogIds.length > 0)
  ) {
    await updatePortfolioControls(uid, {
      cashBalance: workerPortfolio.cashBalance,
      realizedPnl: workerPortfolio.realizedPnl,
      dailyRealizedPnl: workerPortfolio.dailyRealizedPnl,
      dailyResetDate: workerPortfolio.dailyResetDate,
    });
  }

  return { flushedLogIds, flushedTradeIds };
}

export async function publishPublicShowcase(params: {
  employees: AIEmployeeData[];
  trades: TradeRecord[];
  decisionLogs: DecisionLogRecord[];
  snapshots?: MarketSnapshot[];
  startingCapital: number;
  autoPilotEnabled: boolean;
}): Promise<void> {
  const payload = buildPublicShowcasePayload(params);
  const nowMs = payload.updatedAtMs;
  const employeesJson = JSON.stringify(payload.employees).slice(0, 62000);
  const tradesJson = JSON.stringify(payload.trades.slice(0, 25)).slice(0, 62000);
  const decisionsJson = JSON.stringify(payload.decisions.slice(0, 12)).slice(0, 62000);

  const batch = writeBatch(db);
  batch.set(doc(db, 'publicShowcase', 'summary'), {
    totalReturnPct: payload.totalReturnPct,
    winRatePct: payload.winRatePct,
    profitFactor: payload.profitFactor,
    openTradesCount: payload.openTradesCount,
    closedTradesCount: payload.closedTradesCount,
    blockedTradesCount: payload.blockedTradesCount,
    autoPilotActive: payload.autoPilotActive,
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'publicShowcase', 'employees'), {
    payloadJson: employeesJson,
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'publicShowcase', 'trades'), {
    payloadJson: tradesJson,
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'publicShowcase', 'decisions'), {
    payloadJson: decisionsJson,
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch {
    // Non-blocking sync so admin operations remain responsive even if rules are deploying
  }
}

export async function fetchPublicShowcaseFromFirestore(): Promise<PublicShowcasePayload | null> {
  try {
    const [summarySnap, empSnap, tradesSnap, decisionsSnap] = await Promise.all([
      getDoc(doc(db, 'publicShowcase', 'summary')),
      getDoc(doc(db, 'publicShowcase', 'employees')),
      getDoc(doc(db, 'publicShowcase', 'trades')),
      getDoc(doc(db, 'publicShowcase', 'decisions')),
    ]);

    if (!summarySnap.exists()) return null;
    const s = summarySnap.data();

    const employees: PublicEmployeeSummary[] = empSnap.exists()
      ? (JSON.parse(String(empSnap.data().payloadJson || '[]')) as PublicEmployeeSummary[])
      : [];
    const trades: PublicTradeSummary[] = tradesSnap.exists()
      ? (JSON.parse(String(tradesSnap.data().payloadJson || '[]')) as PublicTradeSummary[])
      : [];
    const decisions: PublicDecisionSummary[] = decisionsSnap.exists()
      ? (JSON.parse(String(decisionsSnap.data().payloadJson || '[]')) as PublicDecisionSummary[])
      : [];

    return {
      totalReturnPct: Number(s.totalReturnPct ?? 0),
      winRatePct: Number(s.winRatePct ?? 0),
      profitFactor: Number(s.profitFactor ?? 0),
      openTradesCount: Number(s.openTradesCount ?? 0),
      closedTradesCount: Number(s.closedTradesCount ?? 0),
      blockedTradesCount: Number(s.blockedTradesCount ?? 0),
      autoPilotActive: Boolean(s.autoPilotActive),
      updatedAtMs: Number(s.updatedAtMs ?? Date.now()),
      employees,
      trades,
      decisions,
    };
  } catch {
    return null;
  }
}

