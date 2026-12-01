import type { Metadata } from 'next';
import Link from 'next/link';
import { InformationLayout } from '@/components/InformationLayout';

export const metadata: Metadata = {
  title: 'Terms of Service | A Quiet Place to Study',
  description: 'The ground rules for using A Quiet Place to Study accounts, focus rooms, community features and Distraction Shield.',
};

const sections = [
  { id: 'using-zenith', title: 'Using A Quiet Place to Study', content: <>
    <p>These terms describe the ground rules for using the A Quiet Place to Study website and optional companion software. By using A Quiet Place to Study, you agree to these terms. If you do not agree, do not create an account or use the service.</p>
    <p>A Quiet Place to Study is an independent software project for focus, study and shared accountability. The current project and maintainer are listed in the <a href="https://github.com/MIKEY-CODE-HUB/ZENITH" target="_blank" rel="noreferrer">A Quiet Place to Study repository</a>.</p>
  </> },
  { id: 'accounts', title: 'Accounts and your information', content: <>
    <p>Keep your account credentials private and use an account you are authorized to access. Choose a username and photo that do not impersonate another person or violate their rights.</p>
    <p>You remain responsible for what you enter, upload or share, including room names, task descriptions, profile photos and live media. Upload only material you have permission to use. The <Link href="/privacy">Privacy Policy</Link> explains how the service handles account and session information.</p>
  </> },
  { id: 'community', title: 'Shared rooms and community conduct', content: <>
    <p>Treat other members with respect. Do not harass, threaten, expose another person’s private information, share unlawful or explicit material, or deliberately disrupt a session.</p>
    <p>Join only rooms you are entitled to access. Do not share private invite codes without the host’s permission, bypass room restrictions, impersonate members or manipulate reporting votes.</p>
    <p>Room reporting can lead to a vote and removal when the server’s majority and eligibility rules are met. Room restrictions and moderation actions help protect the group. Report honestly and do not use reporting to target someone unfairly.</p>
  </> },
  { id: 'progress', title: 'Timers, scores and points', content: <>
    <p>Focus scores are estimates based on observed session signals. They are not a measurement of attention, ability, health or academic performance. Camera presence does not prove someone is focused.</p>
    <p>Points and achievements are in-app progress indicators with no cash value. They cannot be sold or redeemed for money. Interaction-room admission uses the points fee shown before you enter, currently based on 30% of eligible weekly points.</p>
    <p>Do not automate fake sessions, interfere with scoring or exploit room capacity and points operations. Your timer, earned progress and saved session history depend on the service and your connection being available.</p>
  </> },
  { id: 'shield-media', title: 'Optional protection and media', content: <>
    <p>Distraction Shield can block navigation, redirect tabs or restrict selected apps while a protected session is active. Review the rules before starting, save important work, and keep any essential work tools accessible.</p>
    <p>The extension and native helpers have different capabilities and require separate permissions. Blocking is a focus aid, not a parental-control or device-security guarantee. Do not rely on it to prevent every possible route around a restriction.</p>
    <p>Camera, microphone and music features are optional. Respect the privacy of others and do not record or distribute their media without permission. Google, Spotify and external media sources have their own terms.</p>
  </> },
  { id: 'availability', title: 'Availability and changes', content: <>
    <p>A Quiet Place to Study is an evolving service. Features may change, and maintenance, device limitations or connection failures may interrupt access. Keep a separate copy of information you cannot afford to lose.</p>
    <p>The service is provided as available, without a promise of uninterrupted or error-free operation. Nothing in these terms takes away rights or protections that applicable law does not allow to be excluded.</p>
    <p>Updates to these terms will appear on this page with a revised date. Review them when the service changes. If you no longer agree, stop using the service.</p>
  </> },
  { id: 'support', title: 'Help and questions', content: <>
    <p>Visit <Link href="/help">Help & support</Link> for setup guidance and the public project issue tracker. Do not publish credentials, private session details or personal account data in public reports.</p>
    <p>For private account or data requests, arrange a private channel with the project maintainer. The current release does not provide a dedicated private support form or mailbox.</p>
  </> },
];

export default function TermsPage() {
  return <InformationLayout eyebrow="The ground rules" title="A good space, together."
    description="Simple expectations for your account, shared rooms, progress and the tools that help you focus."
    updated="28 November 2026" sections={sections} />;
}
