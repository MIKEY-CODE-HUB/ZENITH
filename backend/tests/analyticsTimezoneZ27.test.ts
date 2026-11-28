import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AnalyticsService } from '../src/services/analyticsService.js';
import { prisma } from '../src/config/prisma.js';

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function localDayStart(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

describe('Z-27: Analytics Local Calendar Date Labels', () => {
  let queries: any[];
  let originalFocusSessionDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    queries = [];
    originalFocusSessionDescriptor = Object.getOwnPropertyDescriptor(prisma, 'focusSession');

    Object.defineProperty(prisma, 'focusSession', {
      value: {
        findMany: async (args: any) => {
          queries.push(args);
          return [];
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    if (originalFocusSessionDescriptor) {
      Object.defineProperty(prisma, 'focusSession', originalFocusSessionDescriptor);
    } else {
      delete (prisma as any).focusSession;
    }
  });

  it('returns the same local calendar date used by the daily query range', async () => {
    const expectedStart = localDayStart(new Date());
    const expectedEnd = new Date(expectedStart);
    expectedEnd.setDate(expectedEnd.getDate() + 1);

    const result = await AnalyticsService.getDailyAnalytics('user-z27');

    assert.equal(result.date, localDateKey(expectedStart));
    assert.equal(queries.length, 1);
    assert.equal(queries[0].where.startTime.gte.getTime(), expectedStart.getTime());
    assert.equal(queries[0].where.startTime.lt.getTime(), expectedEnd.getTime());
  });

  it('labels each weekly bucket with the local date matching its weekday and query bounds', async () => {
    const today = new Date();
    const result = await AnalyticsService.getWeeklyAnalytics('user-z27');

    assert.equal(result.length, 7);
    assert.equal(queries.length, 7);

    for (let index = 0; index < 7; index++) {
      const expectedStart = new Date(today);
      expectedStart.setDate(today.getDate() - (6 - index));
      expectedStart.setHours(0, 0, 0, 0);

      const expectedEnd = new Date(expectedStart);
      expectedEnd.setDate(expectedEnd.getDate() + 1);

      assert.equal(result[index].date, localDateKey(expectedStart));
      assert.equal(result[index].day, expectedStart.toLocaleDateString('en-US', { weekday: 'short' }));
      assert.equal(queries[index].where.startTime.gte.getTime(), expectedStart.getTime());
      assert.equal(queries[index].where.startTime.lt.getTime(), expectedEnd.getTime());
      assert.equal(result[index].focusedMinutes, 0);
      assert.equal(result[index].sessionsCount, 0);
    }
  });
});
