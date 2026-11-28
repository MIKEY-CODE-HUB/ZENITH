'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { usePathname } from 'next/navigation';

const workspaceLinks = [
  { href: '/dashboard', label: 'Home' },
  { href: '/rooms', label: 'Join a room' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/blocker', label: 'Distraction Shield' },
];
const informationLinks = [
  { href: '/about', label: 'About Zenith' },
  { href: '/help', label: 'Help & support' },
  { href: '/privacy', label: 'Privacy policy' },
  { href: '/terms', label: 'Terms of service' },
];

export function SiteFooter() {
  const pathname = usePathname();
  if (/^\/focus\/[^/]+\/?$/.test(pathname) || pathname === '/blocker/blocked') return null;

  return (
    <footer className="zenith-site-footer cozy-glass mt-auto border-t border-white/10 text-[#f2e5d7]">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-12">
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-[1.7fr_1fr_1fr] lg:gap-16">
          <div className="col-span-2 space-y-4 lg:col-span-1">
            <Link href="/" aria-label="Zenith welcome page" className="inline-flex items-center gap-2.5 rounded-lg text-lg font-semibold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#ecd0af] text-[#30231c]" aria-hidden>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m10 8 6 4-6 4V8Z" fill="currentColor" strokeWidth="1" /></svg>
              </span>
              Zenith
            </Link>
            <p className="max-w-xs font-serif text-2xl leading-snug text-[#f8eadb]">A little structure.<br />A little more room to focus.</p>
            <p className="max-w-xs text-sm leading-relaxed text-[#d6c6b6]">For quiet study sessions, shared momentum, and time spent on what matters to you.</p>
          </div>
          <nav aria-label="Footer workspace links">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#e6c29f]">Your workspace</h2>
            <ul className="mt-4 space-y-3">
              {workspaceLinks.map(link => <li key={link.href}><Link href={link.href} className="zenith-footer-link" aria-current={pathname === link.href ? 'page' : undefined}>{link.label}</Link></li>)}
            </ul>
          </nav>
          <nav aria-label="Footer information links">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#e6c29f]">Good to know</h2>
            <ul className="mt-4 space-y-3">
              {informationLinks.map(link => <li key={link.href}><Link href={link.href} className="zenith-footer-link" aria-current={pathname === link.href ? 'page' : undefined}>{link.label}</Link></li>)}
            </ul>
          </nav>
        </div>
        <div className="mt-9 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-white/10 pt-5 text-xs text-[#c9b8a7]">
          <p>© {new Date().getFullYear()} Zenith. A quiet place to focus.</p>
          <a href="https://github.com/MIKEY-CODE-HUB/ZENITH" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-sm hover:text-white">View the project <ArrowUpRight size={13} aria-hidden /><span className="sr-only"> (opens in a new tab)</span></a>
        </div>
      </div>
    </footer>
  );
}
