import { NextRequest, NextResponse } from 'next/server';
import { getAlpacaAccountStatus } from '@/lib/alpaca-bridge';
import { getBinanceAccountStatus } from '@/lib/binance-bridge';
import {
  getPrivateOwnerEmail,
  verifyOwnerFirebaseToken,
} from '@/lib/server-auth';
import { isTelegramConfigured } from '@/lib/telegram-service';
import {
  readWorkerState,
  syncOwnerWorkspaceIntoWorker,
} from '@/lib/worker-store';
import {
  AIEmployeeData,
  CloudWorkerConfig,
  CloudWorkerStatusPayload,
  DecisionLogRecord,
  PortfolioData,
  RiskPolicyData,
  TradeRecord,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

async function buildStatusPayload(): Promise<CloudWorkerStatusPayload> {
  const state = readWorkerState();
  const [alpacaPaper, binanceBridge] = await Promise.all([
    getAlpacaAccountStatus(),
    getBinanceAccountStatus(),
  ]);
  return {
    telegramConfigured: isTelegramConfigured(),
    cronSecretConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    ownerEmail: getPrivateOwnerEmail(),
    lastTickAt: state.lastTickAt,
    lastReportAt: state.lastReportAt,
    totalTicks: state.totalTicks,
    lastTickSummary: state.lastTickSummary,
    configSyncedAt: state.configSyncedAt,
    pendingTradesCount: state.pendingTrades.length,
    pendingLogsCount: state.pendingLogs.length,
    pendingTrades: state.pendingTrades,
    pendingLogs: state.pendingLogs,
    workerPortfolio: state.portfolio,
    workerSettings: state.workerSettings,
    alpacaPaper,
    binanceBridge,
  };
}

export async function GET(req: NextRequest) {
  const auth = await verifyOwnerFirebaseToken(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: 'غير مصرح — الوصول محصور بالمالك الموثّق للمنصة.' },
      { status: 401 }
    );
  }

  return NextResponse.json(await buildStatusPayload());
}

interface SyncWorkerBody {
  portfolio?: PortfolioData;
  riskPolicy?: RiskPolicyData;
  employees?: AIEmployeeData[];
  trades?: TradeRecord[];
  decisionLogs?: DecisionLogRecord[];
  workerSettings?: Partial<CloudWorkerConfig>;
  flushPendingIds?: { tradeIds?: string[]; logIds?: string[] };
}

export async function POST(req: NextRequest) {
  const auth = await verifyOwnerFirebaseToken(req);
  if (!auth.authorized || !auth.uid) {
    return NextResponse.json(
      { error: 'غير مصرح — الوصول محصور بالمالك الموثّق للمنصة.' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as SyncWorkerBody;

    const cleanSettings: Partial<CloudWorkerConfig> | undefined =
      body.workerSettings
        ? {
            ...(body.workerSettings.reportIntervalHours &&
            [0.5, 1, 4, 12, 24].includes(body.workerSettings.reportIntervalHours)
              ? {
                  reportIntervalHours: body.workerSettings.reportIntervalHours,
                }
              : {}),
            ...(typeof body.workerSettings.instantTradeAlerts === 'boolean'
              ? { instantTradeAlerts: body.workerSettings.instantTradeAlerts }
              : {}),
            ...(typeof body.workerSettings.strictLiveOnly === 'boolean'
              ? { strictLiveOnly: body.workerSettings.strictLiveOnly }
              : {}),
          }
        : undefined;

    syncOwnerWorkspaceIntoWorker({
      ownerUid: auth.uid,
      portfolio: body.portfolio,
      riskPolicy: body.riskPolicy,
      employees: body.employees,
      trades: body.trades,
      decisionLogs: body.decisionLogs,
      workerSettings: cleanSettings,
      flushPendingIds: body.flushPendingIds,
    });

    return NextResponse.json(await buildStatusPayload());
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'تعذر مزامنة إعدادات العامل الخادمي.',
      },
      { status: 400 }
    );
  }
}
