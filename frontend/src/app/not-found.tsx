import Link from 'next/link';
import { Compass, ArrowRight } from 'lucide-react';

export default function NotFound() {
  return <main className="mx-auto grid min-h-[65dvh] w-full max-w-xl content-center px-5 py-14 text-[#f6ecdf]">
    <section className="cozy-glass rounded-3xl border border-white/10 p-7 sm:p-10">
      <Compass size={28} className="text-[#e3b98f]" aria-hidden />
      <p className="mt-6 text-xs uppercase tracking-[0.18em] text-[#d8bb9e]">Page not found · 404</p>
      <h1 className="mt-3 font-serif text-4xl tracking-tight">Let’s find your way back.</h1>
      <p className="mt-4 text-sm leading-relaxed text-[#dfcebd]">This page may have moved, or the link may be incomplete. Your workspace is just a step away.</p>
      <div className="mt-6 flex flex-wrap items-center gap-5">
        <Link href="/" className="inline-flex items-center gap-2 rounded-xl bg-[#ecd0af] px-4 py-3 text-sm font-semibold text-[#30231c]">Back to A Quiet Place to Study <ArrowRight size={16} aria-hidden /></Link>
        <Link href="/help" className="text-sm text-[#ebd2b8] underline underline-offset-4">Get help</Link>
      </div>
    </section>
  </main>;
}
