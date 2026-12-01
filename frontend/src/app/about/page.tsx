import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Timer, Users, Leaf } from 'lucide-react';
import { InformationLayout } from '@/components/InformationLayout';

export const metadata: Metadata = {
  title: 'About | A Quiet Place to Study',
  description: 'A calmer place to start a task, work alongside others and understand how your focus time went.',
};

export default function AboutPage() {
  return <InformationLayout eyebrow="A note about A Quiet Place to Study" title="Make room for what matters."
    description="Some days, the hardest part is simply beginning. A Quiet Place to Study gives that first step a little structure and a place to land.">
    <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
      <section className="cozy-glass space-y-5 rounded-2xl border border-white/10 p-6 sm:p-8">
        <BookOpen size={24} className="text-[#e8bd92]" aria-hidden />
        <h2 className="font-serif text-3xl leading-tight">Less noise.<br />More time with your work.</h2>
        <div className="space-y-4 text-sm leading-7 text-[#e4d6c7]">
          <p>A study session, a coding problem, a chapter you have been meaning to finish. You do not need a perfect routine to start. Choose one thing, give it some time, and settle in.</p>
          <p>A Quiet Place to Study brings a personal timer, cozy atmospheres, optional room accountability and a view of your progress into one workspace. The room can be shared; your task and pace stay your own.</p>
          <p>Progress is a record to learn from, not a verdict on your day. Focus estimates and session history are there to help you notice patterns and make the next session a little easier.</p>
        </div>
        <Link href="/login?mode=signup" className="inline-flex items-center gap-2 rounded-xl bg-[#ecd0af] px-5 py-3 text-sm font-semibold text-[#30231c] hover:bg-[#f7dfc4]">Find your focus <ArrowRight size={16} aria-hidden /></Link>
      </section>
      <div className="grid gap-4">
        {[
          { icon: Timer, title: 'Start with one intention', text: 'Choose a task and a realistic block of time. Solo sessions count, too.' },
          { icon: Users, title: 'Share a little momentum', text: 'Join a room or invite someone you know. Camera and voice controls remain in your hands.' },
          { icon: Leaf, title: 'Make the space yours', text: 'Pick a cozy background, choose room audio, and leave the busy world outside for a while.' },
        ].map(item => <section key={item.title} className="cozy-glass rounded-2xl border border-white/10 p-5 sm:p-6"><item.icon size={21} className="text-[#e8bd92]" aria-hidden /><h2 className="mt-3 font-semibold">{item.title}</h2><p className="mt-2 text-sm leading-relaxed text-[#d9c8b7]">{item.text}</p></section>)}
      </div>
    </div>
  </InformationLayout>;
}
