'use client';

import { useState } from 'react';
import { UserRound, Flame, Trophy, Clock, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { ProfileThemeButton } from '@/components/ProfileThemeButton';
import { MemberProfile } from '@/lib/types';
import { formatMinutesHuman } from '@/lib/utils';

export function MemberProfileView({ profile }: { profile: MemberProfile }) {
  const [brokenAvatar, setBrokenAvatar] = useState('');
  const stats = profile.stats;
  const days = profile.weeklyActivity ?? [];
  const maxMinutes = Math.max(1, ...days.map(day => day.focusedMinutes));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/leaderboard" className="inline-flex items-center gap-2 text-sm text-zinc-300 underline-offset-4 hover:underline"><ArrowLeft size={16} aria-hidden />Back to leaderboard</Link>
        <ProfileThemeButton />
      </div>
      <section className="flex flex-wrap items-center gap-5 rounded-2xl border border-white/10 cozy-glass p-6">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-zinc-800">
          {profile.avatarUrl && profile.avatarUrl !== brokenAvatar ? <img src={profile.avatarUrl} alt="" onError={() => setBrokenAvatar(profile.avatarUrl ?? '')} className="h-full w-full object-cover" /> : <UserRound size={30} aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-widest text-zinc-400">Community profile</p>
          <h1 className="mt-1 break-words text-2xl font-semibold text-white">{profile.name}</h1>
          <p className="text-sm text-zinc-300 break-all">@{profile.username}</p>
          {profile.preferredActivity && <p className="mt-2 text-sm text-zinc-400">Usually here for {profile.preferredActivity.toLowerCase()}</p>}
        </div>
        {stats && <p className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm"><Flame size={16} className="text-amber-300" aria-hidden />{stats.currentStreak} day streak</p>}
      </section>
      {stats ? <>
        <section aria-label="Focus statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Total focus', formatMinutesHuman(stats.totalFocusedMinutes)], ['Sessions completed', stats.totalSessionsCount],
            ['Average focus score', stats.averageFocusScore === null ? 'Hidden' : `${stats.averageFocusScore}%`],
            ['Longest session', formatMinutesHuman(stats.longestSessionMinutes)],
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-white/10 cozy-glass p-4 sm:p-5"><p className="text-xs text-zinc-400">{label}</p><p className="mt-2 text-2xl font-semibold text-white">{value}</p></div>)}
        </section>
        <section aria-labelledby="weekly-focus-title" className="rounded-2xl border border-white/10 cozy-glass p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 id="weekly-focus-title" className="flex items-center gap-2 font-semibold"><Clock size={17} aria-hidden />A week of focus</h2><p className="mt-1 text-xs text-zinc-400">Completed sessions · Daily totals in UTC</p></div>
            <p className="text-sm text-emerald-200">{formatMinutesHuman(days.reduce((total, day) => total + day.focusedMinutes, 0))} this week</p>
          </div>
          <ol className="mt-6 grid grid-cols-7 gap-2 sm:gap-4">
            {days.map(day => <li key={day.date} className="min-w-0 text-center">
              <span className="block text-[10px] sm:text-xs text-zinc-300 tabular-nums">{day.focusedMinutes}m</span>
              <div className="relative my-2 h-28 overflow-hidden rounded-md bg-white/5" aria-hidden><div className="absolute bottom-0 w-full rounded-md bg-emerald-200/75" style={{ height: `${day.focusedMinutes ? Math.max(3, day.focusedMinutes / maxMinutes * 100) : 0}%` }} /></div>
              <span className="text-[10px] sm:text-xs text-zinc-400">{new Date(`${day.date}T00:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' })}</span>
              <span className="sr-only">{day.date}, {day.sessions} completed sessions</span>
            </li>)}
          </ol>
          {stats.totalSessionsCount === 0 && <p className="mt-4 text-sm text-zinc-400">The first focus session is still ahead.</p>}
          {stats.bestFocusScore !== null && <p className="mt-5 border-t border-white/10 pt-4 text-sm text-zinc-300">Personal best focus score <strong className="ml-2 text-white">{stats.bestFocusScore}%</strong></p>}
          <p className="mt-3 text-xs text-zinc-400">Focus scores estimate focus from observed session signals.</p>
        </section>
        <section aria-labelledby="member-achievements-title" className="rounded-2xl border border-white/10 cozy-glass p-5 sm:p-6">
          <h2 id="member-achievements-title" className="flex items-center gap-2 font-semibold"><Trophy size={17} className="text-amber-200" aria-hidden />Achievements <span className="text-sm font-normal text-zinc-400">{profile.userAchievements.length} unlocked</span></h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {profile.userAchievements.map(item => <article key={item.id} className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <span className="text-2xl" aria-hidden>{item.achievement.icon}</span>
              <div><h3 className="text-sm font-semibold">{item.achievement.title}</h3><p className="mt-1 text-xs text-zinc-300">{item.achievement.description}</p><p className="mt-2 text-xs text-zinc-400">Earned {new Date(item.unlockedAt).toLocaleDateString()}</p></div>
            </article>)}
          </div>
          {!profile.userAchievements.length && <p className="mt-3 text-sm text-zinc-400">Achievements will appear here as milestones are reached.</p>}
        </section>
      </> : <p className="rounded-2xl border border-white/10 cozy-glass p-6 text-sm text-zinc-300">This member keeps their focus statistics private.</p>}
    </div>
  );
}
