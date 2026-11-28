import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';
import { Request, Response } from 'express';
import { AuthController } from '../src/controllers/authController.js';
import { prisma } from '../src/config/prisma.js';
import { createTestGoogleIdToken } from '../src/utils/googleAuth.js';
import { verifyToken } from '../src/utils/jwt.js';

interface InMemoryUser {
  id: string;
  name: string;
  username: string;
  email: string | null;
  phoneNumber: string | null;
  passwordHash: string | null;
  googleId: string | null;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  verificationToken: string | null;
  verificationTokenExpiry: Date | null;
  otpCode: string | null;
  otpExpiresAt: Date | null;
  otpAttempts: number;
  otpCooldownUntil: Date | null;
  resetToken: string | null;
  resetTokenExpiry: Date | null;
  avatarUrl: string | null;
  preferredActivity: string;
  settings?: Record<string, unknown> | null;
}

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

function matchesWhere(user: InMemoryUser, where: Record<string, any>): boolean {
  for (const [field, condition] of Object.entries(where)) {
    const actual = (user as any)[field];
    if (condition !== null && typeof condition === 'object' && !(condition instanceof Date)) {
      if ('gt' in condition) {
        if (!(actual instanceof Date) || actual <= condition.gt) return false;
      }
      if ('gte' in condition) {
        if (!(actual instanceof Date) || actual < condition.gte) return false;
      }
      if ('lt' in condition) {
        if (typeof actual !== 'number' || actual >= condition.lt) return false;
      }
      if ('lte' in condition) {
        if (typeof actual !== 'number' || actual > condition.lte) return false;
      }
    } else if (actual !== condition) {
      return false;
    }
  }
  return true;
}

function applyUpdateData(current: InMemoryUser, data: Record<string, any>): InMemoryUser {
  const next: InMemoryUser = { ...current };
  for (const [key, value] of Object.entries(data)) {
    if (key === 'otpAttempts' && value && typeof value === 'object' && 'increment' in value) {
      next.otpAttempts = current.otpAttempts + Number((value as { increment: number }).increment);
    } else {
      (next as any)[key] = value;
    }
  }
  return next;
}

function cloneUser(user: InMemoryUser, include?: { settings?: boolean }) {
  return include?.settings
    ? { ...user, settings: user.settings ? { ...user.settings } : null }
    : { ...user };
}

describe('Z-01: Phone OTP Verification Integrity (Isolated In-Memory Store)', () => {
  let users: InMemoryUser[];
  let originalNodeEnv: string | undefined;
  let originalUserDescriptor: PropertyDescriptor | undefined;
  let mockUserDelegate: {
    findUnique: (args: any) => Promise<any>;
    findFirst: (args: any) => Promise<any>;
    create: (args: any) => Promise<any>;
    update: (args: any) => Promise<any>;
    updateMany: (args: any) => Promise<{ count: number }>;
  };

  beforeEach(() => {
    users = [];
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    originalUserDescriptor = Object.getOwnPropertyDescriptor(prisma, 'user');

    mockUserDelegate = {
      findUnique: async ({ where, include }: any) => {
        const found = users.find((u) => matchesWhere(u, where));
        return found ? cloneUser(found, include) : null;
      },
      findFirst: async ({ where, include }: any) => {
        const found = users.find((u) => matchesWhere(u, where));
        return found ? cloneUser(found, include) : null;
      },
      create: async ({ data, include }: any) => {
        if (users.some((u) => u.username === data.username)) {
          throw new Error('Unique constraint failed on username');
        }
        if (data.phoneNumber && users.some((u) => u.phoneNumber === data.phoneNumber)) {
          throw new Error('Unique constraint failed on phoneNumber');
        }
        if (data.email && users.some((u) => u.email === data.email)) {
          throw new Error('Unique constraint failed on email');
        }
        if (data.googleId && users.some((u) => u.googleId === data.googleId)) {
          throw new Error('Unique constraint failed on googleId');
        }

        const created: InMemoryUser = {
          id: crypto.randomUUID(),
          name: data.name ?? 'Scholar',
          username: data.username,
          email: data.email ?? null,
          phoneNumber: data.phoneNumber ?? null,
          passwordHash: data.passwordHash ?? null,
          googleId: data.googleId ?? null,
          isEmailVerified: data.isEmailVerified ?? true,
          isPhoneVerified: data.isPhoneVerified ?? false,
          verificationToken: data.verificationToken ?? null,
          verificationTokenExpiry: data.verificationTokenExpiry ?? null,
          otpCode: data.otpCode ?? null,
          otpExpiresAt: data.otpExpiresAt ?? null,
          otpAttempts: data.otpAttempts ?? 0,
          otpCooldownUntil: data.otpCooldownUntil ?? null,
          resetToken: data.resetToken ?? null,
          resetTokenExpiry: data.resetTokenExpiry ?? null,
          avatarUrl: data.avatarUrl ?? null,
          preferredActivity: data.preferredActivity ?? 'Coding',
          settings: data.settings?.create ? { ...data.settings.create } : null,
        };
        users.push(created);
        return cloneUser(created, include);
      },
      update: async ({ where, data, include }: any) => {
        const idx = users.findIndex((u) => matchesWhere(u, where));
        if (idx === -1) throw new Error('Record to update not found');
        users[idx] = applyUpdateData(users[idx], data);
        return cloneUser(users[idx], include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (let i = 0; i < users.length; i++) {
          if (matchesWhere(users[i], where)) {
            users[i] = applyUpdateData(users[i], data);
            count++;
          }
        }
        return { count };
      },
    };

    Object.defineProperty(prisma, 'user', {
      value: mockUserDelegate,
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
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('rejects verifyPhoneOtp for an unknown phone number without creating an account or token', async () => {
    const req = {
      body: { phoneNumber: '+15550001111', otpCode: '000000', name: 'Attacker' },
    } as unknown as Request;
    const { res, getStatus, getBody } = createMockResponse();

    await AuthController.verifyPhoneOtp(req, res);

    assert.strictEqual(getStatus(), 400);
    assert.strictEqual(getBody()?.success, false);
    assert.strictEqual(getBody()?.token, undefined);
    assert.strictEqual(users.length, 0);
  });

  it('saves OTP challenge for new phone number as unverified, uses crypto.randomInt(), and logs neither OTP nor full phone number', async () => {
    const randomIntSpy = mock.method(
      crypto as unknown as { randomInt: (min: number, max: number) => number },
      'randomInt'
    );
    const mathRandomSpy = mock.method(Math, 'random');
    const logSpy = mock.method(console, 'log', () => {});

    const req = {
      body: { phoneNumber: '+1 555 222 3333' },
    } as unknown as Request;
    const { res, getStatus, getBody } = createMockResponse();

    await AuthController.sendPhoneOtp(req, res);

    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getBody()?.success, true);
    assert.strictEqual(getBody()?.cooldownSeconds, 60);
    assert.match(String(getBody()?.devCode), /^\d{6}$/);

    assert.strictEqual(randomIntSpy.mock.callCount(), 1);
    assert.deepStrictEqual(randomIntSpy.mock.calls[0].arguments, [100000, 1000000]);
    assert.strictEqual(mathRandomSpy.mock.callCount(), 0);

    assert.strictEqual(users.length, 1);
    const created = users[0];
    assert.strictEqual(created.phoneNumber, '+15552223333');
    assert.strictEqual(created.isPhoneVerified, false);
    assert.strictEqual(created.otpCode, getBody()?.devCode);
    assert.strictEqual(created.otpAttempts, 0);
    assert.ok(created.otpExpiresAt && created.otpExpiresAt > new Date());
    assert.ok(created.otpCooldownUntil && created.otpCooldownUntil > new Date());

    for (const call of logSpy.mock.calls) {
      const rendered = call.arguments.map((arg) => String(arg)).join(' ');
      assert.ok(!rendered.includes(created.otpCode!), 'OTP code must never be logged');
      assert.ok(!rendered.includes('+15552223333'), 'Full phone number must not be logged');
      assert.ok(!rendered.includes('5552223333'), 'Phone number digits must not be logged');
    }
  });

  it('omits devCode in production while keeping development-only devCode behavior', async () => {
    process.env.NODE_ENV = 'production';
    mock.method(console, 'log', () => {});

    const req = {
      body: { phoneNumber: '+15552224444' },
    } as unknown as Request;
    const { res, getStatus, getBody } = createMockResponse();

    await AuthController.sendPhoneOtp(req, res);

    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getBody()?.success, true);
    assert.strictEqual(getBody()?.devCode, undefined);
    assert.strictEqual(users.length, 1);
    assert.strictEqual(users[0].isPhoneVerified, false);
    assert.match(String(users[0].otpCode), /^\d{6}$/);
  });

  it('verifies valid OTP, sets isPhoneVerified=true, clears OTP fields, and prevents sequential OTP reuse', async () => {
    mock.method(console, 'log', () => {});

    const sendRes = createMockResponse();
    await AuthController.sendPhoneOtp(
      { body: { phoneNumber: '+15553334444' } } as unknown as Request,
      sendRes.res
    );

    const issuedCode = sendRes.getBody()?.devCode;
    assert.ok(issuedCode);
    assert.strictEqual(users[0].isPhoneVerified, false);

    const verifyReq = {
      body: { phoneNumber: '+15553334444', otpCode: issuedCode, name: 'New Scholar' },
    } as unknown as Request;
    const verifyRes = createMockResponse();
    await AuthController.verifyPhoneOtp(verifyReq, verifyRes.res);

    assert.strictEqual(verifyRes.getStatus(), 200);
    assert.strictEqual(verifyRes.getBody()?.success, true);
    assert.strictEqual(verifyRes.getBody()?.user?.isPhoneVerified, true);
    assert.strictEqual(verifyRes.getBody()?.user?.name, 'New Scholar');
    assert.strictEqual(verifyRes.getBody()?.user?.otpCode, undefined);
    assert.ok(verifyRes.getBody()?.token);
    assert.strictEqual(verifyToken(verifyRes.getBody()?.token)?.userId, users[0].id);

    assert.strictEqual(users[0].isPhoneVerified, true);
    assert.strictEqual(users[0].otpCode, null);
    assert.strictEqual(users[0].otpExpiresAt, null);
    assert.strictEqual(users[0].otpAttempts, 0);

    // Sequential reuse attempt with the same OTP must fail
    const reuseRes = createMockResponse();
    await AuthController.verifyPhoneOtp(verifyReq, reuseRes.res);

    assert.strictEqual(reuseRes.getStatus(), 400);
    assert.strictEqual(reuseRes.getBody()?.success, false);
    assert.strictEqual(reuseRes.getBody()?.token, undefined);
  });

  it('prevents concurrent OTP reuse so two simultaneous verification requests cannot both succeed', async () => {
    mock.method(console, 'log', () => {});

    const sendRes = createMockResponse();
    await AuthController.sendPhoneOtp(
      { body: { phoneNumber: '+15558889999' } } as unknown as Request,
      sendRes.res
    );
    const issuedCode = sendRes.getBody()?.devCode as string;
    assert.match(issuedCode, /^\d{6}$/);

    // Synchronize both initial findUnique lookups so both concurrent calls
    // observe the unconsumed OTP before either reaches updateMany.
    const baseFindUnique = mockUserDelegate.findUnique;
    let initialReads = 0;
    let releaseReads!: () => void;
    const bothReadsArrived = new Promise<void>((resolve) => {
      releaseReads = resolve;
    });

    mockUserDelegate.findUnique = async (args: any) => {
      const result = await baseFindUnique(args);
      if (args?.where?.phoneNumber === '+15558889999') {
        initialReads++;
        if (initialReads === 2) {
          releaseReads();
        }
        await bothReadsArrived;
      }
      return result;
    };

    const req1 = {
      body: { phoneNumber: '+15558889999', otpCode: issuedCode, name: 'Concurrent One' },
    } as unknown as Request;
    const req2 = {
      body: { phoneNumber: '+15558889999', otpCode: issuedCode, name: 'Concurrent Two' },
    } as unknown as Request;
    const res1 = createMockResponse();
    const res2 = createMockResponse();

    await Promise.all([
      AuthController.verifyPhoneOtp(req1, res1.res),
      AuthController.verifyPhoneOtp(req2, res2.res),
    ]);

    const outcomes = [
      { status: res1.getStatus(), body: res1.getBody() },
      { status: res2.getStatus(), body: res2.getBody() },
    ];
    const successes = outcomes.filter((o) => o.status === 200);
    const failures = outcomes.filter((o) => o.status === 400);

    assert.strictEqual(successes.length, 1, 'Exactly one concurrent request may succeed');
    assert.strictEqual(failures.length, 1, 'Second concurrent request must fail');
    assert.strictEqual(successes[0].body?.success, true);
    assert.ok(successes[0].body?.token);
    assert.strictEqual(verifyToken(successes[0].body?.token)?.userId, users[0].id);

    assert.strictEqual(failures[0].body?.success, false);
    assert.strictEqual(failures[0].body?.token, undefined);
    assert.strictEqual(users[0].isPhoneVerified, true);
    assert.strictEqual(users[0].otpCode, null);
    assert.strictEqual(users[0].otpExpiresAt, null);
    assert.strictEqual(users[0].otpAttempts, 0);
  });

  it('increments failed attempts and enforces the five-attempt limit even if valid OTP is later supplied', async () => {
    mock.method(console, 'log', () => {});

    const sendRes = createMockResponse();
    await AuthController.sendPhoneOtp(
      { body: { phoneNumber: '+15554445555' } } as unknown as Request,
      sendRes.res
    );
    const realOtp = sendRes.getBody()?.devCode as string;
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';

    for (let attempt = 1; attempt <= 5; attempt++) {
      const wrongRes = createMockResponse();
      await AuthController.verifyPhoneOtp(
        { body: { phoneNumber: '+15554445555', otpCode: wrongOtp } } as unknown as Request,
        wrongRes.res
      );
      assert.strictEqual(wrongRes.getStatus(), 400);
      assert.strictEqual(wrongRes.getBody()?.success, false);
      assert.strictEqual(users[0].otpAttempts, attempt);
      assert.strictEqual(users[0].isPhoneVerified, false);
    }

    const lockedRes = createMockResponse();
    await AuthController.verifyPhoneOtp(
      { body: { phoneNumber: '+15554445555', otpCode: realOtp } } as unknown as Request,
      lockedRes.res
    );

    assert.strictEqual(lockedRes.getStatus(), 400);
    assert.strictEqual(lockedRes.getBody()?.success, false);
    assert.match(lockedRes.getBody()?.error, /Too many failed attempts/i);
    assert.strictEqual(lockedRes.getBody()?.token, undefined);
    assert.strictEqual(users[0].isPhoneVerified, false);
  });

  it('enforces OTP expiry and keeps account unverified', async () => {
    mock.method(console, 'log', () => {});

    const sendRes = createMockResponse();
    await AuthController.sendPhoneOtp(
      { body: { phoneNumber: '+15556667777' } } as unknown as Request,
      sendRes.res
    );
    const realOtp = sendRes.getBody()?.devCode as string;
    users[0].otpExpiresAt = new Date(Date.now() - 1000);

    const expiredRes = createMockResponse();
    await AuthController.verifyPhoneOtp(
      { body: { phoneNumber: '+15556667777', otpCode: realOtp } } as unknown as Request,
      expiredRes.res
    );

    assert.strictEqual(expiredRes.getStatus(), 400);
    assert.strictEqual(expiredRes.getBody()?.success, false);
    assert.match(expiredRes.getBody()?.error, /expired/i);
    assert.strictEqual(expiredRes.getBody()?.token, undefined);
    assert.strictEqual(users[0].isPhoneVerified, false);
  });

  it('preserves existing verified accounts and Google authentication behavior', async () => {
    mock.method(console, 'log', () => {});

    users.push({
      id: 'verified-user-1',
      name: 'Verified Owner',
      username: 'verified_owner',
      email: 'owner@zenith.test',
      phoneNumber: '+15557778888',
      passwordHash: null,
      googleId: 'goog-owner-sub',
      isEmailVerified: true,
      isPhoneVerified: true,
      verificationToken: null,
      verificationTokenExpiry: null,
      otpCode: null,
      otpExpiresAt: null,
      otpAttempts: 0,
      otpCooldownUntil: null,
      resetToken: null,
      resetTokenExpiry: null,
      avatarUrl: null,
      preferredActivity: 'Coding',
      settings: { appearanceMode: 'dark' },
    });

    const sendRes = createMockResponse();
    await AuthController.sendPhoneOtp(
      { body: { phoneNumber: '+15557778888' } } as unknown as Request,
      sendRes.res
    );
    assert.strictEqual(sendRes.getStatus(), 200);
    assert.strictEqual(users[0].isPhoneVerified, true);

    const verifyRes = createMockResponse();
    await AuthController.verifyPhoneOtp(
      {
        body: {
          phoneNumber: '+15557778888',
          otpCode: sendRes.getBody()?.devCode,
          name: 'Attempted Overwrite',
        },
      } as unknown as Request,
      verifyRes.res
    );

    assert.strictEqual(verifyRes.getStatus(), 200);
    assert.strictEqual(verifyRes.getBody()?.user?.id, 'verified-user-1');
    assert.strictEqual(verifyRes.getBody()?.user?.name, 'Verified Owner');
    assert.strictEqual(verifyRes.getBody()?.user?.isPhoneVerified, true);
    assert.strictEqual(verifyRes.getBody()?.user?.googleId, 'goog-owner-sub');
    assert.strictEqual(verifyToken(verifyRes.getBody()?.token)?.userId, 'verified-user-1');

    // Google auth signs in the existing verified Google account and creates new Google accounts
    const existingGoogleToken = createTestGoogleIdToken({
      sub: 'goog-owner-sub',
      email: 'owner@zenith.test',
      name: 'Verified Owner',
    });
    const existingGoogleRes = createMockResponse();
    await AuthController.googleAuth(
      { body: { idToken: existingGoogleToken } } as unknown as Request,
      existingGoogleRes.res
    );

    assert.strictEqual(existingGoogleRes.getStatus(), 200);
    assert.strictEqual(existingGoogleRes.getBody()?.success, true);
    assert.strictEqual(existingGoogleRes.getBody()?.user?.id, 'verified-user-1');
    assert.strictEqual(existingGoogleRes.getBody()?.user?.isPhoneVerified, true);
    assert.strictEqual(verifyToken(existingGoogleRes.getBody()?.token)?.userId, 'verified-user-1');

    const newGoogleToken = createTestGoogleIdToken({
      sub: 'goog-new-scholar-sub',
      email: 'newgoogle@zenith.test',
      name: 'Google Scholar',
    });
    const newGoogleRes = createMockResponse();
    await AuthController.googleAuth(
      { body: { idToken: newGoogleToken } } as unknown as Request,
      newGoogleRes.res
    );

    assert.strictEqual(newGoogleRes.getStatus(), 200);
    assert.strictEqual(newGoogleRes.getBody()?.success, true);
    assert.strictEqual(newGoogleRes.getBody()?.user?.email, 'newgoogle@zenith.test');
    assert.strictEqual(newGoogleRes.getBody()?.user?.googleId, 'goog-new-scholar-sub');
    assert.strictEqual(users.length, 2);
  });
});
