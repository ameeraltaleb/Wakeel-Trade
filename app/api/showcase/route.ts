import { NextResponse } from 'next/server';
import { getAllMarketSnapshots } from '@/lib/market-engine';
import { buildPublicShowcasePayload } from '@/lib/showcase-sanitizer';
import { DEFAULT_WATCHLIST } from '@/lib/types';
import { readWorkerState } from '@/lib/worker-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const state = readWorkerState();
    const snapshots = await getAllMarketSnapshots(DEFAULT_WATCHLIST, '1h');

    const payload = buildPublicShowcasePayload({
      employees: state.employees,
      trades: state.trades,
      decisionLogs: state.decisionLogs,
      snapshots,
      startingCapital: state.portfolio?.startingCapital ?? 100000,
      autoPilotEnabled: Boolean(state.portfolio?.autoPilotEnabled),
    });

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      buildPublicShowcasePayload({
        employees: [],
        trades: [],
        decisionLogs: [],
      })
    );
  }
}
