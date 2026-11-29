'use client';

import Link from 'next/link';
import { RotateCcw } from 'lucide-react';

export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="mx-auto grid min-h-[65dvh] w-full max-w-xl content-center px-5 py-14 text-[#f6ecdf]">
    <section className="cozy-glass rounded-3xl border border-white/10 p-7 sm:p-10">
      <p className="text-xs uppercase tracking-[0.18em] text-[#d8bb9e]">A small interruption</p>
      <h1 className="mt-3 font-serif text-3xl">This page couldn’t finish loading.</h1>
      <p className="mt-4 text-sm leading-relaxed text-[#dfcebd]">Please try again. If it keeps happening, the help page has a way to report the issue.</p>
      <div className="mt-6 flex flex-wrap items-center gap-5">
        <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-xl bg-[#ecd0af] px-4 py-3 text-sm font-semibold text-[#30231c]"><RotateCcw size={16} aria-hidden />Try again</button>
        <Link href="/help" className="text-sm text-[#ebd2b8] underline underline-offset-4">Get help</Link>
      </div>
    </section>
  </main>;
}
