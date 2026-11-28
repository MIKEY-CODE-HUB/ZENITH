'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { MemberProfile } from '@/lib/types';
import { useAuth } from '@/contexts/AuthContext';
import { Sidebar } from '@/components/Sidebar';
import { MemberProfileView } from '@/components/MemberProfileView';

export default function CommunityProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const [result, setResult] = useState<{ id: string; profile?: MemberProfile; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setResult(null);
    api.getMemberProfile(id).then(({ profile }) => {
      if (!cancelled) setResult({ id, profile });
    }).catch(error => {
      if (!cancelled) setResult({ id, error: error instanceof ApiError && error.status === 404
        ? 'This member could not be found.' : 'Could not load this profile. Please try again.' });
    });
    return () => { cancelled = true; };
  }, [id, userId, attempt]);

  return <div className="flex min-h-[calc(100dvh-3.5rem)] text-zinc-100">
    <Sidebar />
    <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 p-5 sm:p-8">
      {authLoading ? <p role="status">Loading…</p> : !user ? <Link href="/login" className="underline">Log in to view community profiles</Link>
        : !result || result.id !== id ? <p role="status">Loading profile…</p>
        : result.profile ? <MemberProfileView profile={result.profile} />
        : <div className="space-y-4"><h1 className="text-2xl font-semibold">Community profile</h1><p role="alert">{result.error}</p><button type="button" className="underline" onClick={() => setAttempt(value => value + 1)}>Try again</button><Link className="ml-4 underline" href="/leaderboard">Back to leaderboard</Link></div>}
    </main>
  </div>;
}
