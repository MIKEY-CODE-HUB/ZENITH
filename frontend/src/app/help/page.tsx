import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Shield, UserRound, Download } from 'lucide-react';
import { InformationLayout } from '@/components/InformationLayout';

export const metadata: Metadata = {
  title: 'Help & Support | A Quiet Place to Study',
  description: 'Get help with A Quiet Place to Study accounts, profile themes, rooms, cameras, audio, focus scores and Distraction Shield setup.',
};

const questions = [
  { title: 'How do I start a focus session?', answer: <p>Log in and choose <strong>Start Focus</strong> from Home. Enter your task and duration, then choose a solo session or a room. Your timer belongs to your session, so people in the same room can work at different paces.</p> },
  { title: 'Can I use Google or a password?', answer: <p>Both are available on the <Link href="/login">login page</Link>. Password accounts use a unique username and a password of at least 12 characters. Use the same method you used when creating the account. A Google account does not automatically have a separate A Quiet Place to Study password.</p> },
  { title: 'Where do I change my background?', answer: <p>Use <strong>Customize Theme</strong> on the page. In the picker, choose the page group, preview a scene and apply it. The <strong>Profiles</strong> group changes your view of both your own and other members’ profiles. Choices are saved in the current browser. Custom links must point to a publicly accessible image or video.</p> },
  { title: 'How do private room codes work?', answer: <p>Choose <strong>Create Room</strong>, then create a room as a host or join as a member using the host’s code. Share a private invite only with people you want in that room.</p> },
  { title: 'Why is my camera preview missing?', answer: <p>Check that the room’s Camera control is on and that your browser allows camera access for A Quiet Place to Study. Close another app that may be using the camera, then retry the room control. Your timer can continue while camera access is unavailable. Microphone permission is separate.</p> },
  { title: 'Where are the music and audio controls?', answer: <p>Audio is available inside focus rooms. Open <strong>Music</strong> in the room dock for tracks, Spotify and white noise. The browser may require a Play click before allowing sound. Room voice and background music have separate controls.</p> },
  { title: 'Does the Chrome extension also block phone or desktop apps?', answer: <p>The Chrome extension handles websites in Chrome. Desktop and Android protection need their respective companion apps and permissions. Visit <Link href="/blocker#install-shield">Distraction Shield setup</Link>, install the appropriate package, then select <strong>Check setup</strong>. Blocking rules apply during a protected session.</p> },
  { title: 'Apple says it cannot verify the Mac installer. What should I do?', answer: <p>The current Mac helper is unsigned. Review the download before approving it. If you trust it, follow the Mac approval steps under <Link href="/blocker#install-shield">Shield setup</Link> and Apple’s per-app <a href="https://support.apple.com/102445" target="_blank" rel="noreferrer">Open Anyway instructions</a>. Keep your Mac’s security protections enabled.</p> },
  { title: 'What does a focus score mean?', answer: <p>A score is an estimate based on observed session signals such as idle time, time away and block attempts. It is not proof of attention or ability. A camera being on does not prove focus. Use the session breakdown to understand which signals contributed.</p> },
  { title: 'Can I change my username or download my records?', answer: <p>Choose <Link href="/profile">Profile → Edit profile</Link> to update your username or photo. You can export saved records from <Link href="/settings">Settings</Link>. For data retention and account-deletion limitations in this release, see the <Link href="/privacy#choices">Privacy Policy</Link>.</p> },
];

export default function HelpPage() {
  return <InformationLayout eyebrow="A hand when you need one" title="Let’s get you settled."
    description="A few practical answers, so you can spend less time setting up and more time on the work you came to do.">
    <div className="grid gap-3 sm:grid-cols-3">
      {[
        { href: '/blocker#install-shield', title: 'Set up Shield', text: 'Website and app protection', icon: Shield },
        { href: '/profile', title: 'Your profile', text: 'Username, photo and progress', icon: UserRound },
        { href: '/settings', title: 'Your settings', text: 'Privacy, preferences and export', icon: Download },
      ].map(item => <Link key={item.href} href={item.href} className="cozy-glass rounded-2xl border border-white/10 p-5 hover:border-[#e7c39e]/40"><item.icon size={20} className="text-[#e8bd92]" aria-hidden /><h2 className="mt-3 text-sm font-semibold">{item.title}</h2><p className="mt-1 text-xs text-[#d8c7b6]">{item.text}</p></Link>)}
    </div>
    <section aria-labelledby="questions-title" className="mt-8">
      <h2 id="questions-title" className="font-serif text-2xl">Common questions</h2>
      <div className="cozy-glass mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 px-5 sm:px-7">
        {questions.map(question => <details key={question.title} className="group py-5"><summary className="cursor-pointer rounded-sm pr-3 text-sm font-medium leading-relaxed text-[#faecdc]">{question.title}</summary><div className="zenith-information-copy mt-3 max-w-3xl text-sm leading-7 text-[#dfcebd]">{question.answer}</div></details>)}
      </div>
    </section>
    <section className="cozy-glass mt-7 rounded-2xl border border-white/10 p-5 sm:p-7">
      <h2 className="text-lg font-semibold">Something still feels off?</h2>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-[#dfcebd]">Report a bug or suggest an improvement on the project’s public issue tracker. Include the page, what you expected, what happened, and your browser or device. Remove personal details from screenshots.</p>
      <a href="https://github.com/MIKEY-CODE-HUB/ZENITH/issues" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#ecd0af] px-4 py-2.5 text-sm font-semibold text-[#30231c] hover:bg-[#f7dfc4]">Open project support <ArrowUpRight size={16} aria-hidden /><span className="sr-only"> (opens in a new tab)</span></a>
      <p className="mt-4 text-xs leading-relaxed text-[#cbb6a0]">The tracker is public. Do not post passwords, sign-in tokens, private session content or account data. Confidential account requests need a private channel arranged with the maintainer; a dedicated private mailbox is not configured yet.</p>
    </section>
  </InformationLayout>;
}
