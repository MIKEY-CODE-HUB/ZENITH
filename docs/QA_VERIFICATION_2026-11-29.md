# Zenith verification — 29 November 2026

## Result

All runnable JavaScript/TypeScript tests pass after four test-maintenance changes. This is evidence for the covered behaviors, not certification that every feature works on every device.

Application source: production release `c827d0f6f37db5367f42d2af602b26c15a136d61` (its source tree also matches local merge `6137e7b`). The changes accompanying this report affect tests only. Production was not redeployed during this verification.

| Check | Result | Scope |
| --- | --- | --- |
| Backend production build | Pass | Prisma client generation and TypeScript compilation |
| Frontend production build | Pass | Next.js production compilation and static/dynamic route generation |
| Backend `npm test` | 153 passed, 0 failed | 46 suites, no cancellations or skipped cases; completed naturally in approximately 11.6 seconds |
| Focus tracker, Chrome extension and desktop JavaScript tests | 24 passed, 0 failed | Node test runner across all three directories |
| Live HTTP checks | 24 passed | Read-only requests to the Vercel production domain, including expected authentication failures |
| Download archive integrity | 4 passed | Chrome, Mac, Windows and Android archives have valid ZIP CRCs |
| Vercel runtime error query | No errors returned | One-hour window at the time of testing; not an ongoing monitoring guarantee |
| Windows Go tests | Blocked | A usable Go SDK is not installed; the `go` executable in the workspace is not the Go compiler |
| Android build/device tests | Not verified | Android SDK/emulator and a connected device were unavailable; no Android automated test suite exists in the repository |

## Backend coverage exercised

The suite used a new disposable local PostgreSQL 17.12 cluster and Node.js 24.22.3. It did not connect to the production database. Database creation and test records were confined to that cluster, which was stopped afterward.

| Feature | Evidence exercised | Limit |
| --- | --- | --- |
| Username/password accounts | Registration, hashing, duplicate usernames, wrong/unknown credentials and authenticated identity | Synthetic local accounts; live sign-in was not completed |
| Google authentication | Token validation and production authentication guard tests | No real Google account consent/sign-in or external key rotation test |
| Phone OTP | Verification, retry/expiry and production restriction regression tests | No SMS delivery verified |
| Profiles | Own profile sanitization, member aggregates, profile edits, avatar validation and activity/score privacy | Live account-specific screens not exercised |
| Rooms and invitations | Admission, private invites, rotation/revocation/expiry, capacities, collision retries and allocation tests | No production load test or large concurrent user benchmark |
| Interaction rooms and points | Entry confirmation, 30% weekly points accounting and concurrency/idempotency regressions | Synthetic database state |
| Focus sessions | Start/resume/abandon/end, ownership, recorded events, summary/scoring, history pagination and goal progress | Real background tab suspension and long sessions not independently verified in a browser |
| Analytics and achievements | Aggregate calculations, local calendar labels, streak/achievement behavior and empty states | No historical production account reconciliation |
| Moderation | Reports, eligible voters, corroboration/quorum, restrictions, expiration and simultaneous-vote behavior | Local integration checks |
| Presence and WebRTC signaling | Multiple authenticated Socket.IO clients, reconnects, room caps, media-state updates and offer/answer/ICE forwarding | Signaling is not proof of real camera/audio transport across networks |
| Shield | Policy tiers, isolation, session activation/recovery/expiry, rule installation/rollback and native bridge protocol behavior | Mocked browser/native environments; physical device enforcement not certified |
| Goals and export | Goal ownership, completion, linked-session progress and scoped account export | Local authenticated HTTP integration tests |
| n8n | HMAC determinism/tampering and graceful failed webhook delivery | No configured external automation workflow executed |

## Failures investigated and corrected

The first database-backed run had 147 passes and 6 failures. Those failures were caused by stale test doubles or expectations:

1. Room-list fixtures did not include the Prisma `_count.participants` projection now used by the controller. Added that projection.
2. Room allocation response doubles lacked Express `getHeader`/`setHeader` methods used by request logging. Added those methods.
3. A room-code retry assertion expected host admission during room creation. The current contract admits users through the join flow; the test now verifies that room creation does not create membership. Retry limits and unique-code behavior remain asserted.
4. A profile test expected the previous unrestricted account/session spread. It now asserts the explicit profile allowlist and checks that account-only fields and the unbounded session relation are absent. All nine original authentication-secret exclusion checks remain.

A separate test lifecycle issue prevented the ordinary runner from exiting after the presence suite. Its teardown now closes the Socket.IO server and disconnects Prisma. The final run used the repository's ordinary `npm test` command, without `--test-force-exit`, and returned exit code 0.

## Production checks

Host: `https://zenith-dusky-theta.vercel.app`.

Successful public/readiness checks (expected HTTP 200):

- `/api/health`, `/api/ready`
- `/api/rooms`, category filters for EDUCATION/INTERACTION, and a search with no matching rooms
- `/zenith-extension.zip`, `/zenith-mac-shield.zip`, `/zenith-windows-shield.zip`, `/zenith-shield-android-preview.apk`

Protected endpoints correctly rejected anonymous requests (expected HTTP 401):

- `/api/auth/me`
- `/api/users/profile`, `/api/users/leaderboard`, `/api/users/export`
- `/api/sessions/history`, `/api/sessions/active`
- `/api/analytics/daily`, `/api/analytics/weekly`
- `/api/blocker/resources`, `/api/blocker/status`
- `/api/points`, `/api/goals`
- `/api/moderation/active/nonexistent_qa_probe`, `/api/interaction/quote`

Browser navigation inspected the welcome, login, About, Help, Privacy and Terms pages and the initial states of workspace routes. The login screen rendered username/password controls and the Google button. Without an authenticated session, the profile page offered a login link and Shield displayed a sign-in/reload message instead of private rules. These are anonymous-state checks, not signed-in feature acceptance tests.

HTTP probes from the execution workspace included approximately 4.7–6.9 seconds of end-to-end latency per request, including its network/proxy path. These measurements do not isolate application/server latency and are not a performance benchmark.

## Remaining acceptance work

Before claiming every feature works proficiently on real devices:

- Complete live Google and username/password sign-in with a dedicated QA account; verify persistence, logout, settings, themes and account-specific pages through the browser.
- Run the UI at phone/tablet/desktop sizes and inspect layout, keyboard navigation, forms and error recovery. This run did not validate mobile/tablet layouts.
- Test camera and microphone with two accounts on different networks, including permission denial, reconnection and TURN relay fallback.
- Install the Chrome extension and native Mac/Windows/Android helpers on their supported operating systems; verify blocking, expiry, stopping, recovery and uninstall behavior on actual devices.
- Run the Windows Go suite with a real Go SDK and build/test the Android application with its SDK/emulator.
- Verify external SMS/email/n8n delivery if those integrations are part of the release promise.
- Run an agreed concurrency/performance workload and measure user-visible latency and resource usage.

No product code changes or further production deployments were required for the automated results reported here. Passing the suite does not replace the remaining acceptance work above.
