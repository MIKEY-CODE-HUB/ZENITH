import type { Metadata } from 'next';
import Link from 'next/link';
import { InformationLayout } from '@/components/InformationLayout';

export const metadata: Metadata = {
  title: 'Privacy Policy | A Quiet Place to Study',
  description: 'How A Quiet Place to Study handles account information, focus sessions, live media, profile visibility and Distraction Shield data.',
};

const sections = [
  { id: 'overview', title: 'What this policy covers', content: <>
    <p>This policy describes the A Quiet Place to Study website and its optional Distraction Shield extension and companion apps. A Quiet Place to Study is an independent focus and study project maintained through the <a href="https://github.com/MIKEY-CODE-HUB/ZENITH" target="_blank" rel="noreferrer">A Quiet Place to Study project repository</a>.</p>
    <p>The information below describes the current release. It does not cover another participant’s device, a website you visit from A Quiet Place to Study, or a third-party music service.</p>
  </> },
  { id: 'information', title: 'Information A Quiet Place to Study saves', content: <>
    <ul>
      <li><strong>Account information.</strong> Your name, username, profile photo and preferences. Google sign-in also provides your verified Google account identifier and email address. For password accounts, A Quiet Place to Study saves a salted password hash rather than the password itself.</li>
      <li><strong>Focus activity.</strong> Tasks, goals, notes, session times, duration, observed idle or away events, scores, points and achievements. This supports your history, progress and session recovery.</li>
      <li><strong>Rooms and safety.</strong> Room membership, host and invite details, moderation reports, votes and restrictions needed to operate shared rooms.</li>
      <li><strong>Technical information.</strong> Hosting and application logs may include request identifiers, routes, errors, timestamps, IP addresses and browser information needed to deliver and troubleshoot the service.</li>
    </ul>
    <p>A Quiet Place to Study uses these records to provide your account, sessions, room access, progress and safety features. The application does not include an advertising marketplace or sell access to your account records.</p>
  </> },
  { id: 'visibility', title: 'Profiles and room visibility', content: <>
    <p>Your name, username and avatar identify you to other members. Community profiles and leaderboards can show aggregate focus totals, streaks, completed sessions and achievements. Profile background choices are saved in your browser and change your own view.</p>
    <p>Private activity settings hide aggregate community statistics; the score-visibility setting controls whether others see your score. Your private session titles, notes, goals and email address are not included in the community profile response.</p>
    <p>People in the same room see the room roster and any media you choose to share. Use <Link href="/settings">Settings</Link> to review available visibility controls.</p>
  </> },
  { id: 'media', title: 'Camera and microphone', content: <>
    <p>Camera and microphone access require browser permission. If you turn a device on, live audio or video is sent to authorized room participants using WebRTC. Connection setup can use external connectivity servers, and participants or connectivity providers may learn network information such as your IP address.</p>
    <p>The current A Quiet Place to Study room implementation has no built-in video or audio recording feature. This does not prevent another participant from making a recording on their own device. Share only what you are comfortable showing to the room.</p>
    <p>You can turn your camera or microphone off from the room controls and revoke permissions through your browser.</p>
  </> },
  { id: 'shield', title: 'Distraction Shield data', content: <>
    <p>The optional Chrome extension checks navigation destinations and the active A Quiet Place to Study session to apply your selected rules. Blocking is tied to a protected focus session. The website separately observes signals such as tab visibility, inactivity and reconnects to explain the session result.</p>
    <p>Block-attempt records can include the blocked website domain or app identifier, time, action and linked focus session. These details can be saved with your account and session history; they are more than a numerical count.</p>
    <p>Optional desktop helpers use operating-system access to identify a restricted foreground app. Android’s optional Accessibility and VPN features act on the device to redirect from or disconnect selected apps. These features require separate installation and permissions; a Chrome extension alone cannot control all desktop or phone apps.</p>
    <p>You can review rules in <Link href="/blocker">Distraction Shield</Link> and remove the extension or companion software through the browser or operating system.</p>
  </> },
  { id: 'storage', title: 'Browser storage and other services', content: <>
    <p>A Quiet Place to Study uses local and session storage for sign-in tokens, background selections, audio preferences and session recovery. Signing out removes the app’s sign-in token; other local preferences may remain until you clear site data.</p>
    <p>Vercel hosts the website, and Railway hosts the API and database. Google handles Google sign-in. Optional Spotify embeds, remote background images and media sources connect your browser to their providers when those features load. Those providers apply their own privacy policies and may use cookies or receive your IP address.</p>
    <p>The current website code does not load advertising or marketing analytics scripts. Third-party embeds may use their own storage. Clearing browser data does not delete your saved A Quiet Place to Study account or session history.</p>
  </> },
  { id: 'choices', title: 'Your choices and saved records', content: <>
    <p>You can edit your username and photo in <Link href="/profile">Profile</Link>, change available visibility preferences in <Link href="/settings">Settings</Link>, and download your saved account data using <strong>Settings → Export account data</strong>.</p>
    <p>This release does not apply a fixed automatic expiry to saved account and session records, and does not currently offer self-service account deletion. Signing out does not erase those records. For deletion, correction or other private account requests, contact the project maintainer through a private channel you have arranged with them. Do not put personal account information in a public issue.</p>
    <p>Access controls, password hashing and encrypted network connections help protect the service. No online service can promise absolute security.</p>
  </> },
  { id: 'questions', title: 'Questions and updates', content: <>
    <p>The <Link href="/help">Help & support page</Link> links to the project and its maintainer. Public issues are suitable for general bug reports and questions, without personal information. A dedicated private privacy-request form or mailbox is not configured in this release.</p>
    <p>This page will be updated when the way A Quiet Place to Study handles data changes. The date above identifies the version you are reading.</p>
  </> },
];

export default function PrivacyPolicyPage() {
  return <InformationLayout eyebrow="Your space, your information" title="Privacy, in plain language."
    description="What A Quiet Place to Study saves, what other members can see, and the choices you have while you focus."
    updated="28 November 2026" sections={sections} />;
}
