import crypto from 'crypto';
import { NextRequest } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { PRIVATE_OWNER_EMAIL } from './types';

export function getPrivateOwnerEmail(): string {
  return (process.env.OWNER_EMAIL || PRIVATE_OWNER_EMAIL).trim().toLowerCase();
}

export function verifyCronSecret(req: NextRequest): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) return false;

  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerToken = req.headers.get('x-cron-secret')?.trim() || '';
  const candidate = bearerToken || headerToken;

  if (!candidate) return false;

  const a = Buffer.from(candidate);
  const b = Buffer.from(configuredSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function verifyOwnerFirebaseToken(
  req: NextRequest
): Promise<{ authorized: boolean; uid?: string; email?: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const idToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!idToken) {
    return { authorized: false };
  }

  const apiKey = firebaseConfig.apiKey;
  if (!apiKey) {
    return { authorized: false };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      return { authorized: false };
    }

    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };

    const user = data.users?.[0];
    if (!user?.email || !user.emailVerified || !user.localId) {
      return { authorized: false };
    }

    const expectedOwner = getPrivateOwnerEmail();
    if (user.email.trim().toLowerCase() !== expectedOwner) {
      return { authorized: false };
    }

    return {
      authorized: true,
      uid: user.localId,
      email: user.email.trim().toLowerCase(),
    };
  } catch {
    return { authorized: false };
  }
}

export async function verifyCronOrOwner(
  req: NextRequest
): Promise<{ authorized: boolean; source: 'cron' | 'owner' | 'none'; uid?: string }> {
  if (verifyCronSecret(req)) {
    return { authorized: true, source: 'cron' };
  }
  const ownerCheck = await verifyOwnerFirebaseToken(req);
  if (ownerCheck.authorized) {
    return { authorized: true, source: 'owner', uid: ownerCheck.uid };
  }
  return { authorized: false, source: 'none' };
}
