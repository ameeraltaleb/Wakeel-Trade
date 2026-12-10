import { FirebaseProvider } from '@/lib/firebase-provider';
import TradingTerminal from '@/components/TradingTerminal';

export const dynamic = 'force-dynamic';

export default function AdminPage() {
  return (
    <FirebaseProvider>
      <TradingTerminal />
    </FirebaseProvider>
  );
}
