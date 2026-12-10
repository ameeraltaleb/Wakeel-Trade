import { FirebaseProvider } from '@/lib/firebase-provider';
import PublicShowcaseView from '@/components/PublicShowcaseView';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <FirebaseProvider>
      <PublicShowcaseView />
    </FirebaseProvider>
  );
}
