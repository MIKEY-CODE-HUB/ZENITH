import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { app } from '../src/server.js';
import { prisma } from '../src/config/prisma.js';
import { generateToken } from '../src/utils/jwt.js';

describe('Member profiles and profile editing', () => {
  const server = createServer(app);
  const suffix = randomUUID().slice(0, 8);
  let base: string;
  let owner: { id: string; username: string };
  let viewer: { id: string; username: string };
  let achievementId: string;
  let token: string;

  before(async () => {
    owner = await prisma.user.create({ data: { name: 'Profile Owner', username: `profile_${suffix}`,
      email: `${suffix}@example.test`, passwordHash: 'never-public', settings: { create: {} } } });
    viewer = await prisma.user.create({ data: { name: 'Profile Viewer', username: `viewer_${suffix}` } });
    token = generateToken({ userId: owner.id, username: owner.username });
    const achievement = await prisma.achievement.create({ data: { code: `PROFILE_TEST_${suffix}`,
      title: 'Milestone', description: 'A test milestone', icon: '🌱', category: 'SESSIONS', requirementCount: 1 } });
    achievementId = achievement.id;
    await prisma.userAchievement.create({ data: { userId: owner.id, achievementId } });
    await prisma.focusSession.createMany({ data: [
      { userId: owner.id, status: 'COMPLETED', focusedDuration: 1800, focusScore: 80, plannedDuration: 30,
        specificActivity: 'Private task', notes: 'Private notes' },
      { userId: owner.id, status: 'COMPLETED', focusedDuration: 3600, focusScore: 100, plannedDuration: 60 },
      { userId: owner.id, status: 'ACTIVE', focusedDuration: 9000, focusScore: 100, plannedDuration: 150 },
    ] });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert(address && typeof address !== 'string');
    base = `http://127.0.0.1:${address.port}/api`;
  });

  after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await prisma.user.deleteMany({ where: { id: { in: [owner?.id, viewer?.id].filter(Boolean) } } });
    if (achievementId) await prisma.achievement.delete({ where: { id: achievementId } });
  });

  async function patch(body: unknown, authorization: string | null = token) {
    const response = await fetch(`${base}/users/profile`, { method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}) },
      body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }

  async function member(viewerId = viewer.id) {
    const response = await fetch(`${base}/users/${owner.id}/profile`, {
      headers: { Authorization: `Bearer ${generateToken({ userId: viewerId, username: 'viewer' })}` },
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  }

  it('publishes only completed-session aggregates and achievements', async () => {
    const { status, body } = await member();
    assert.equal(status, 200);
    assert.equal(body.profile.stats.totalFocusedMinutes, 90);
    assert.equal(body.profile.stats.totalSessionsCount, 2);
    assert.equal(body.profile.stats.averageFocusScore, 90);
    assert.equal(body.profile.stats.longestSessionMinutes, 60);
    assert.equal(body.profile.weeklyActivity.length, 7);
    assert.equal(body.profile.weeklyActivity.reduce((total: number, day: { focusedMinutes: number }) => total + day.focusedMinutes, 0), 90);
    assert.equal(body.profile.userAchievements[0].achievement.title, 'Milestone');
    assert.equal(body.profile.preferredActivity, null);
    for (const secret of ['email', 'passwordHash', 'settings', 'recentSessions', 'Private notes', 'Private task']) {
      assert(!JSON.stringify(body).includes(secret));
    }
  });

  it('honors private activity and hidden scores including leaderboard results', async () => {
    await prisma.userSettings.update({ where: { userId: owner.id }, data: { showFocusScore: false } });
    assert.equal((await member()).body.profile.stats.averageFocusScore, null);
    assert.equal((await member()).body.profile.stats.bestFocusScore, null);
    await prisma.userSettings.update({ where: { userId: owner.id }, data: { activityVisibility: 'Private' } });
    const hidden = (await member()).body.profile;
    assert.equal(hidden.stats, null);
    assert.equal(hidden.weeklyActivity, null);
    assert.deepEqual(hidden.userAchievements, []);
    assert.equal((await member(owner.id)).body.profile.stats.totalFocusedMinutes, 90);
    const leaderboard = await fetch(`${base}/users/leaderboard`, { headers: {
      Authorization: `Bearer ${generateToken({ userId: viewer.id, username: viewer.username })}`,
    } });
    const data = await leaderboard.json();
    assert.equal(leaderboard.status, 200);
    assert(!data.leaderboard.some((item: { id: string }) => item.id === owner.id));
  });

  it('requires auth, prevents impersonation and validates usernames and images', async () => {
    assert.equal((await patch({ username: 'noauth' }, null)).status, 401);
    assert.equal((await patch({ username: 'okname', id: viewer.id })).status, 400);
    assert.equal((await patch({ username: 'a' })).status, 400);
    assert.equal((await patch({ username: viewer.username })).status, 409);
    assert.equal((await patch({ avatarUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
    assert.equal((await patch({ avatarUrl: 'data:image/jpeg;base64,aGVsbG8=' })).status, 400);
    assert.equal((await patch({ avatarUrl: 'https://example.test/photo.jpg' })).status, 400);
    const corruptPhoto = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 0, 255, 217]).toString('base64');
    assert.equal((await patch({ avatarUrl: corruptPhoto })).status, 400);
    const other = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id } });
    assert.equal(other.username, viewer.username);
  });

  it('persists username and photo changes and exposes them through me and profiles', async () => {
    const jpeg = await sharp({ create: { width: 128, height: 128, channels: 3, background: '#d8b498' } }).jpeg().toBuffer();
    const avatarUrl = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    const username = `renamed_${suffix}`;
    const updated = await patch({ username: username.toUpperCase(), avatarUrl });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.user.username, username);
    const savedAvatar = updated.body.user.avatarUrl;
    assert(savedAvatar.startsWith('data:image/jpeg;base64,'));
    const photo = await sharp(Buffer.from(savedAvatar.split(',')[1], 'base64')).metadata();
    assert.equal(photo.width, 256);
    assert.equal(photo.height, 256);
    assert.equal(photo.exif, undefined);
    assert.equal(updated.body.user.email, undefined);
    const me = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    const account = (await me.json()).user;
    assert.equal(account.username, username);
    assert.equal(account.avatarUrl, savedAvatar);
    assert.equal((await member(owner.id)).body.profile.username, username);
    assert.equal((await patch({ avatarUrl: null })).status, 200);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).avatarUrl, null);
  });

  it('returns clear errors for unknown members and requires a session to view profiles', async () => {
    assert.equal((await fetch(`${base}/users/${owner.id}/profile`)).status, 401);
    for (const id of [randomUUID(), 'not-a-member']) {
      const response = await fetch(`${base}/users/${id}/profile`, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status, 404);
    }
  });
});
