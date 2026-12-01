import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { StreakAchievementService } from '../src/services/streakAchievementService.js';
import { AnalyticsService } from '../src/services/analyticsService.js';
import { prisma } from '../src/config/prisma.js';

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

describe('BLOCKER_SHIELD Achievement Evaluation & Monthly/Records Local Calendar Dates', () => {
  let originalDescriptors: Record<string, PropertyDescriptor | undefined>;
  let createdUnlocks: any[];
  let completedSessions: any[];
  let blockAttemptsCount: number;

  beforeEach(() => {
    createdUnlocks = [];
    completedSessions = [];
    blockAttemptsCount = 0;

    originalDescriptors = {
      achievement: Object.getOwnPropertyDescriptor(prisma, 'achievement'),
      userAchievement: Object.getOwnPropertyDescriptor(prisma, 'userAchievement'),
      focusSession: Object.getOwnPropertyDescriptor(prisma, 'focusSession'),
      blockAttempt: Object.getOwnPropertyDescriptor(prisma, 'blockAttempt'),
    };

    Object.defineProperty(prisma, 'achievement', {
      value: {
        findMany: async () => [
          {
            id: 'ach-blocker-shield',
            code: 'BLOCKER_SHIELD',
            title: 'Iron Shield',
            requirementCount: 20,
          },
        ],
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'userAchievement', {
      value: {
        findMany: async () => [],
        create: async ({ data }: any) => {
          const record = { id: 'ua-1', ...data, achievement: { code: 'BLOCKER_SHIELD', title: 'Iron Shield' } };
          createdUnlocks.push(record);
          return record;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'focusSession', {
      value: {
        findMany: async () => completedSessions,
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'blockAttempt', {
      value: {
        count: async () => blockAttemptsCount,
        findMany: async () => [],
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    mock.restoreAll();
    for (const [key, desc] of Object.entries(originalDescriptors)) {
      if (desc) Object.defineProperty(prisma, key, desc);
      else delete (prisma as any)[key];
    }
  });

  it('unlocks BLOCKER_SHIELD once total intercepted attempts reach 20', async () => {
    mock.method(StreakAchievementService, 'calculateStreak', async () => 1);
    blockAttemptsCount = 22;

    const unlocked = await StreakAchievementService.evaluateAchievements('user-shield-1');
    assert.equal(unlocked.length, 1);
    assert.equal(unlocked[0].code, 'BLOCKER_SHIELD');
    assert.equal(createdUnlocks.length, 1);
  });

  it('does not unlock BLOCKER_SHIELD below threshold', async () => {
    mock.method(StreakAchievementService, 'calculateStreak', async () => 1);
    blockAttemptsCount = 19;

    const unlocked = await StreakAchievementService.evaluateAchievements('user-shield-2');
    assert.equal(unlocked.length, 0);
  });

  it('aggregates monthly analytics and bestFocusDay using local calendar dates', async () => {
    const sampleDate = new Date(2026, 10, 15, 0, 15, 0);
    completedSessions = [
      {
        startTime: sampleDate,
        focusedDuration: 1800,
        distractedDuration: 0,
        idleDuration: 0,
        focusScore: 95,
      },
    ];
    mock.method(StreakAchievementService, 'calculateStreak', async () => 1);

    const monthly = await AnalyticsService.getMonthlyAnalytics('user-tz');
    assert.equal(monthly.length, 1);
    assert.equal(monthly[0].date, localDateKey(sampleDate));

    const rewarding = await AnalyticsService.getRewardingAnalytics('user-tz');
    assert.equal(rewarding.personalRecords.bestFocusDay.date, localDateKey(sampleDate));
  });
});
