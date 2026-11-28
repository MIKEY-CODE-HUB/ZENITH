import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import { Response } from 'express';
import { UserController } from '../src/controllers/userController.js';
import { AuthenticatedRequest } from '../src/middleware/authMiddleware.js';
import { prisma } from '../src/config/prisma.js';
import { StreakAchievementService } from '../src/services/streakAchievementService.js';

const SENSITIVE_PROFILE_FIELDS = [
  'passwordHash',
  'otpCode',
  'otpExpiresAt',
  'otpAttempts',
  'otpCooldownUntil',
  'resetToken',
  'resetTokenExpiry',
  'verificationToken',
  'verificationTokenExpiry',
] as const;

function createMockResponse() {
  let statusCode = 200;
  let body: any = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('Z-16: Profile API Sensitive Field Sanitization (Isolated In-Memory Store)', () => {
  let usersById: Map<string, any>;
  let originalUserDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    usersById = new Map<string, any>();
    originalUserDescriptor = Object.getOwnPropertyDescriptor(prisma, 'user');

    Object.defineProperty(prisma, 'user', {
      value: {
        findUnique: async ({ where }: { where: { id?: string } }) => {
          if (!where?.id) return null;
          const user = usersById.get(where.id);
          return user ? { ...user } : null;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    mock.restoreAll();
    if (originalUserDescriptor) {
      Object.defineProperty(prisma, 'user', originalUserDescriptor);
    } else {
      delete (prisma as any).user;
    }
  });

  it('omits all nine sensitive fields while preserving safe fields, relations, and computed statistics', async () => {
    const createdAt = new Date('2026-10-01T10:00:00.000Z');
    const updatedAt = new Date('2026-11-01T10:00:00.000Z');
    const sessions = [
      { id: 's1', focusedDuration: 3600, focusScore: 95, status: 'COMPLETED', startTime: new Date('2026-11-06T10:00:00.000Z') },
      { id: 's2', focusedDuration: 1800, focusScore: 85, status: 'COMPLETED', startTime: new Date('2026-11-05T10:00:00.000Z') },
      { id: 's3', focusedDuration: 1500, focusScore: 80, status: 'COMPLETED', startTime: new Date('2026-11-04T10:00:00.000Z') },
      { id: 's4', focusedDuration: 1200, focusScore: 75, status: 'COMPLETED', startTime: new Date('2026-11-03T10:00:00.000Z') },
      { id: 's5', focusedDuration: 900, focusScore: 70, status: 'COMPLETED', startTime: new Date('2026-11-02T10:00:00.000Z') },
      { id: 's6', focusedDuration: 600, focusScore: 75, status: 'COMPLETED', startTime: new Date('2026-11-01T10:00:00.000Z') },
    ];

    const record = {
      id: 'user-z16-1',
      name: 'Ada Lovelace',
      username: 'ada_lovelace',
      email: 'ada@zenith.test',
      phoneNumber: '+15551234567',
      googleId: 'google-sub-ada',
      isEmailVerified: true,
      isPhoneVerified: true,
      avatarUrl: 'https://example.test/ada.png',
      preferredActivity: 'Coding',
      typicalDuration: 50,
      cameraAccountability: true,
      distractionWarnings: true,
      streakTracking: true,
      createdAt,
      updatedAt,
      // All nine sensitive / auth-internal fields populated
      passwordHash: '$2a$10$secretbcryptpasswordhashvalue',
      otpCode: '849201',
      otpExpiresAt: new Date(Date.now() + 300_000),
      otpAttempts: 3,
      otpCooldownUntil: new Date(Date.now() + 60_000),
      resetToken: 'secret-reset-token-hex-123456',
      resetTokenExpiry: new Date(Date.now() + 900_000),
      verificationToken: 'secret-verification-token-xyz',
      verificationTokenExpiry: new Date(Date.now() + 900_000),
      settings: {
        id: 'settings-1',
        userId: 'user-z16-1',
        appearanceMode: 'dark',
      },
      userAchievements: [
        {
          id: 'ua-1',
          achievementId: 'ach-1',
          achievement: { id: 'ach-1', title: 'First Focus', category: 'CONSISTENCY', icon: '🔥' },
        },
      ],
      focusSessions: sessions,
    };
    usersById.set(record.id, record);

    const streakMock = mock.method(StreakAchievementService, 'calculateStreak', async () => 4);

    const req = { user: { userId: 'user-z16-1', username: 'ada_lovelace' } } as unknown as AuthenticatedRequest;
    const { res, getStatus, getBody } = createMockResponse();

    await UserController.getProfile(req, res);

    assert.strictEqual(getStatus(), 200);
    const body = getBody();
    assert.strictEqual(body?.success, true);
    assert.ok(body?.profile);
    assert.strictEqual(streakMock.mock.callCount(), 1);

    // Every sensitive field must be absent from profile
    for (const field of SENSITIVE_PROFILE_FIELDS) {
      assert.strictEqual(
        Object.prototype.hasOwnProperty.call(body.profile, field),
        false,
        `Sensitive field "${field}" must not be present on profile response`
      );
      assert.strictEqual(body.profile[field], undefined);
    }

    const serialized = JSON.stringify(body);
    assert.ok(!serialized.includes('secretbcryptpasswordhashvalue'));
    assert.ok(!serialized.includes('849201'));
    assert.ok(!serialized.includes('secret-reset-token-hex-123456'));
    assert.ok(!serialized.includes('secret-verification-token-xyz'));

    // Non-sensitive profile fields and relations preserved
    assert.strictEqual(body.profile.id, 'user-z16-1');
    assert.strictEqual(body.profile.name, 'Ada Lovelace');
    assert.strictEqual(body.profile.username, 'ada_lovelace');
    assert.strictEqual(body.profile.email, 'ada@zenith.test');
    assert.strictEqual(body.profile.phoneNumber, '+15551234567');
    assert.strictEqual(body.profile.googleId, 'google-sub-ada');
    assert.strictEqual(body.profile.isEmailVerified, true);
    assert.strictEqual(body.profile.isPhoneVerified, true);
    assert.strictEqual(body.profile.avatarUrl, 'https://example.test/ada.png');
    assert.strictEqual(body.profile.preferredActivity, 'Coding');
    assert.strictEqual(body.profile.typicalDuration, 50);
    assert.strictEqual(body.profile.cameraAccountability, true);
    assert.strictEqual(body.profile.distractionWarnings, true);
    assert.strictEqual(body.profile.streakTracking, true);
    assert.strictEqual(body.profile.createdAt, createdAt);
    assert.strictEqual(body.profile.updatedAt, updatedAt);
    assert.deepStrictEqual(body.profile.settings, record.settings);
    assert.deepStrictEqual(body.profile.userAchievements, record.userAchievements);
    assert.strictEqual(body.profile.focusSessions.length, 6);

    // Computed statistics preserved
    assert.strictEqual(body.profile.currentStreak, 4);
    assert.strictEqual(body.profile.totalFocusedMinutes, 160); // 9600s / 60
    assert.strictEqual(body.profile.totalSessionsCount, 6);
    assert.strictEqual(body.profile.averageFocusScore, 80); // (95+85+80+75+70+75)/6
    assert.strictEqual(body.profile.bestFocusScore, 95);
    assert.strictEqual(body.profile.longestSessionMinutes, 60); // 3600s / 60
    assert.strictEqual(body.profile.recentSessions.length, 5);
    assert.deepStrictEqual(body.profile.recentSessions, sessions.slice(0, 5));
  });

  it('handles zero completed sessions cleanly while still stripping all nine sensitive fields', async () => {
    usersById.set('user-z16-empty', {
      id: 'user-z16-empty',
      name: 'Grace Hopper',
      username: 'grace_hopper',
      email: 'grace@zenith.test',
      phoneNumber: null,
      googleId: null,
      isEmailVerified: true,
      isPhoneVerified: false,
      avatarUrl: null,
      preferredActivity: 'Coding',
      typicalDuration: 50,
      cameraAccountability: true,
      distractionWarnings: true,
      streakTracking: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      passwordHash: null,
      otpCode: null,
      otpExpiresAt: null,
      otpAttempts: 0,
      otpCooldownUntil: null,
      resetToken: null,
      resetTokenExpiry: null,
      verificationToken: null,
      verificationTokenExpiry: null,
      settings: null,
      userAchievements: [],
      focusSessions: [],
    });

    mock.method(StreakAchievementService, 'calculateStreak', async () => 0);

    const req = { user: { userId: 'user-z16-empty', username: 'grace_hopper' } } as unknown as AuthenticatedRequest;
    const { res, getStatus, getBody } = createMockResponse();

    await UserController.getProfile(req, res);

    assert.strictEqual(getStatus(), 200);
    const body = getBody();
    assert.strictEqual(body?.success, true);

    for (const field of SENSITIVE_PROFILE_FIELDS) {
      assert.strictEqual(Object.prototype.hasOwnProperty.call(body.profile, field), false);
    }

    assert.strictEqual(body.profile.currentStreak, 0);
    assert.strictEqual(body.profile.totalFocusedMinutes, 0);
    assert.strictEqual(body.profile.totalSessionsCount, 0);
    assert.strictEqual(body.profile.averageFocusScore, 0);
    assert.strictEqual(body.profile.bestFocusScore, 0);
    assert.strictEqual(body.profile.longestSessionMinutes, 0);
    assert.deepStrictEqual(body.profile.recentSessions, []);
  });

  it('returns 404 when user is not found', async () => {
    const streakMock = mock.method(StreakAchievementService, 'calculateStreak', async () => 0);

    const req = { user: { userId: 'nonexistent-user', username: 'missing' } } as unknown as AuthenticatedRequest;
    const { res, getStatus, getBody } = createMockResponse();

    await UserController.getProfile(req, res);

    assert.strictEqual(getStatus(), 404);
    assert.deepStrictEqual(getBody(), { success: false, error: 'User not found' });
    assert.strictEqual(streakMock.mock.callCount(), 0);
  });
});
