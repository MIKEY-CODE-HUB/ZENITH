import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'express';
import { SessionController } from '../src/controllers/sessionController.js';
import { RoomController } from '../src/controllers/roomController.js';
import { AuthenticatedRequest } from '../src/middleware/authMiddleware.js';
import { PointService } from '../src/services/pointService.js';
import { StreakAchievementService } from '../src/services/streakAchievementService.js';
import { prisma } from '../src/config/prisma.js';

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

describe('Session Completion Idempotency, Room Code Resolution & Room Bounds', () => {
  let originalDescriptors: Record<string, PropertyDescriptor | undefined>;
  let createdSessions: any[];
  let updatedSessionPayloads: any[];
  let activeSessionState: any;
  let pointAwardCalls: number;
  let createdRooms: any[];

  beforeEach(() => {
    createdSessions = [];
    updatedSessionPayloads = [];
    createdRooms = [];
    pointAwardCalls = 0;
    activeSessionState = {
      id: 'session-1',
      userId: 'user-1',
      plannedDuration: 50,
      category: 'EDUCATION',
      status: 'ACTIVE',
    };

    originalDescriptors = {
      focusSession: Object.getOwnPropertyDescriptor(prisma, 'focusSession'),
      blockerSession: Object.getOwnPropertyDescriptor(prisma, 'blockerSession'),
      focusEvent: Object.getOwnPropertyDescriptor(prisma, 'focusEvent'),
      blockAttempt: Object.getOwnPropertyDescriptor(prisma, 'blockAttempt'),
      room: Object.getOwnPropertyDescriptor(prisma, 'room'),
      roomParticipant: Object.getOwnPropertyDescriptor(prisma, 'roomParticipant'),
    };

    Object.defineProperty(prisma, 'focusSession', {
      value: {
        updateMany: async () => ({ count: 0 }),
        create: async ({ data }: any) => {
          const s = { id: 'new-session-1', ...data };
          createdSessions.push(s);
          return s;
        },
        findFirst: async ({ where }: any) => {
          if (where.id === activeSessionState?.id && where.userId === activeSessionState?.userId) {
            return activeSessionState;
          }
          return null;
        },
        update: async ({ data }: any) => {
          updatedSessionPayloads.push(data);
          activeSessionState = { ...activeSessionState, ...data };
          return activeSessionState;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'blockerSession', {
      value: {
        updateMany: async () => ({ count: 0 }),
        upsert: async () => ({ id: 'blocker-1' }),
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'focusEvent', {
      value: {
        create: async () => ({ id: 'evt-1' }),
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'blockAttempt', {
      value: {
        count: async () => 0,
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'room', {
      value: {
        findFirst: async ({ where }: any) => {
          if (where.OR?.some((c: any) => c.roomCode === 'EDU-GRIND-01')) {
            return { id: 'uuid-edu-grind-01' };
          }
          return null;
        },
        create: async ({ data }: any) => {
          const room = { id: 'room-created-1', ...data };
          createdRooms.push(room);
          return room;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'roomParticipant', {
      value: {
        create: async () => ({ id: 'rp-1' }),
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    mock.method(PointService, 'awardSessionPoints', async () => {
      pointAwardCalls += 1;
      return { totalAwarded: 50, breakdown: { base: 50, qualityBonus: 0, categoryBonus: 0 } };
    });
    mock.method(PointService, 'getUserPointSummary', async () => ({
      weeklyPoints: 50,
      lifetimePoints: 50,
      currentStreakDays: 1,
    }));
    mock.method(StreakAchievementService, 'evaluateSessionAchievements', async () => []);
    mock.method(StreakAchievementService, 'calculateCurrentStreak', async () => 1);
  });

  afterEach(() => {
    mock.restoreAll();
    for (const [key, desc] of Object.entries(originalDescriptors)) {
      if (desc) Object.defineProperty(prisma, key, desc);
      else delete (prisma as any)[key];
    }
  });

  it('resolves roomCode to canonical Room.id and clamps negative plannedDuration on startSession', async () => {
    const resp = createMockResponse();
    await SessionController.startSession(
      {
        user: { userId: 'user-1', username: 'u1' },
        body: { roomId: 'edu-grind-01', plannedDuration: -25 },
      } as unknown as AuthenticatedRequest,
      resp.res
    );

    assert.equal(resp.getStatus(), 201);
    assert.equal(createdSessions[0].roomId, 'uuid-edu-grind-01');
    assert.equal(createdSessions[0].plannedDuration, 50);
  });

  it('rejects duplicate endSession calls so points are never awarded twice', async () => {
    const firstResp = createMockResponse();
    await SessionController.endSession(
      {
        user: { userId: 'user-1', username: 'u1' },
        params: { sessionId: 'session-1' },
        body: { focusedDuration: 3000 },
      } as unknown as AuthenticatedRequest,
      firstResp.res
    );

    assert.equal(firstResp.getStatus(), 200);
    assert.equal(pointAwardCalls, 1);

    const secondResp = createMockResponse();
    await SessionController.endSession(
      {
        user: { userId: 'user-1', username: 'u1' },
        params: { sessionId: 'session-1' },
        body: { focusedDuration: 3000 },
      } as unknown as AuthenticatedRequest,
      secondResp.res
    );

    assert.equal(secondResp.getStatus(), 409);
    assert.equal(pointAwardCalls, 1);
  });

  it('clamps negative telemetry numbers to 0 on endSession', async () => {
    const resp = createMockResponse();
    await SessionController.endSession(
      {
        user: { userId: 'user-1', username: 'u1' },
        params: { sessionId: 'session-1' },
        body: {
          focusedDuration: -100,
          distractedDuration: -50,
          idleDuration: -20,
          tabSwitchCount: -3,
          warningCount: -2,
          longestFocusStreak: -90,
        },
      } as unknown as AuthenticatedRequest,
      resp.res
    );

    assert.equal(resp.getStatus(), 200);
    assert.equal(updatedSessionPayloads[0].focusedDuration, 0);
    assert.equal(updatedSessionPayloads[0].distractedDuration, 0);
    assert.equal(updatedSessionPayloads[0].idleDuration, 0);
    assert.equal(updatedSessionPayloads[0].tabSwitchCount, 0);
    assert.equal(updatedSessionPayloads[0].warningCount, 0);
    assert.equal(updatedSessionPayloads[0].longestFocusStreak, 0);
  });

  it('enforces 6-participant interaction cap even when category is lowercase', async () => {
    const resp = createMockResponse();
    await RoomController.createRoom(
      {
        user: { userId: 'user-1', username: 'u1' },
        body: { name: 'Voice Circle', category: 'interaction', maxParticipants: 10, duration: -5 },
      } as unknown as AuthenticatedRequest,
      resp.res
    );

    assert.equal(resp.getStatus(), 201);
    assert.equal(createdRooms[0].category, 'INTERACTION');
    assert.equal(createdRooms[0].maxParticipants, 6);
    assert.equal(createdRooms[0].defaultMic, true);
    assert.equal(createdRooms[0].defaultDuration, 50);
  });
});
