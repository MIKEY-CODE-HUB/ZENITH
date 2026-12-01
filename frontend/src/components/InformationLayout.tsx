import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';

type Section = { id: string; title: string; content: ReactNode };

export function InformationLayout({ eyebrow, title, description, updated, sections, children }: {
  eyebrow: string;
  title: string;
  description: string;
  updated?: string;
  sections?: Section[];
  children?: ReactNode;
}) {
  return (
    <main className="zenith-information mx-auto w-full max-w-6xl px-5 py-10 text-[#f6ecdf] sm:px-8 sm:py-14 lg:px-12">
      <Link href="/" className="inline-flex items-center gap-2 rounded-md text-sm text-[#e3cbb4] hover:text-white"><ArrowLeft size={15} aria-hidden />Back to A Quiet Place to Study</Link>
      <header className="my-7 max-w-3xl sm:my-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e9c7a4]">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-4xl leading-[1.1] tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#e8d6c4]">{description}</p>
        {updated && <p className="mt-4 text-xs text-[#d4bfaa]">Last updated <time dateTime="2026-11-28">{updated}</time></p>}
      </header>
      {sections ? (
        <div className="grid items-start gap-5 lg:grid-cols-[14rem_1fr] lg:gap-8">
          <nav aria-label="On this page" className="cozy-glass rounded-2xl border border-white/10 p-5 lg:sticky lg:top-20">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-[#e3c09f]">On this page</h2>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`} className="block rounded-sm text-sm leading-snug text-[#eadbca] hover:text-white"><span className="mr-2 text-xs text-[#bda48e]">{String(index + 1).padStart(2, '0')}</span>{section.title}</a></li>)}
            </ol>
          </nav>
          <article className="cozy-glass divide-y divide-white/10 rounded-2xl border border-white/10 px-5 sm:px-8">
            {sections.map((section, index) => <section key={section.id} id={section.id} className="scroll-mt-24 space-y-4 py-7 sm:py-8">
              <h2 className="flex items-baseline gap-3 text-lg font-semibold text-[#fff2e1]"><span className="text-xs font-normal text-[#baa38c]">{String(index + 1).padStart(2, '0')}</span>{section.title}</h2>
              <div className="zenith-information-copy space-y-3 text-sm leading-7 text-[#e4d6c7]">{section.content}</div>
            </section>)}
          </article>
        </div>
      ) : children}
      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#dec5ad]">
        <Link href="/help" className="rounded-sm underline underline-offset-4 hover:text-white">Help & support</Link>
        <Link href="/privacy" className="rounded-sm underline underline-offset-4 hover:text-white">Privacy policy</Link>
        <Link href="/terms" className="rounded-sm underline underline-offset-4 hover:text-white">Terms of service</Link>
        <a href="https://github.com/MIKEY-CODE-HUB/ZENITH" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-sm hover:text-white">Project & maintainer <ArrowUpRight size={14} aria-hidden /><span className="sr-only"> (opens in a new tab)</span></a>
      </div>
    </main>
  );
}
