import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'express';
import { RoomController } from '../src/controllers/roomController.js';
import { AuthenticatedRequest } from '../src/middleware/authMiddleware.js';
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

function createRoom(scores: number[] = []) {
  return {
    id: 'room-z31',
    name: 'Fresh Focus Room',
    description: 'An isolated room fixture',
    category: 'EDUCATION',
    topic: null,
    activityType: 'Deep Focus',
    atmosphere: 'Rainy Window',
    isSharedAtmosphere: false,
    roomCode: 'FRE-1234',
    isPrivate: false,
    maxParticipants: 10,
    defaultDuration: 50,
    defaultCamera: true,
    defaultMic: false,
    creator: { id: 'user-z31', name: 'Test User', username: 'z31_test', avatarUrl: null },
    participants: [],
    _count: { participants: 0 },
    focusSessions: scores.map((focusScore) => ({ focusScore })),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

describe('Z-31: Room Average Focus Score Empty State', () => {
  let rooms: ReturnType<typeof createRoom>[];
  let detailRoom: ReturnType<typeof createRoom> | null;
  let originalRoomDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    rooms = [createRoom()];
    detailRoom = createRoom();
    originalRoomDescriptor = Object.getOwnPropertyDescriptor(prisma, 'room');

    Object.defineProperty(prisma, 'room', {
      value: {
        findMany: async () => rooms,
        findFirst: async () => detailRoom,
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    mock.restoreAll();
    if (originalRoomDescriptor) Object.defineProperty(prisma, 'room', originalRoomDescriptor);
    else delete (prisma as any).room;
  });

  it('returns 0 for a room-list entry with no completed focus sessions', async () => {
    const response = createMockResponse();
    await RoomController.getRooms(
      { query: {} } as unknown as AuthenticatedRequest,
      response.res,
    );

    assert.equal(response.getStatus(), 200);
    assert.equal(response.getBody()?.success, true);
    assert.equal(response.getBody()?.rooms[0].averageFocusScore, 0);
  });

  it('returns 0 for a room-detail response with no completed focus sessions', async () => {
    const response = createMockResponse();
    await RoomController.getRoom(
      { params: { idOrCode: 'room-z31' } } as unknown as AuthenticatedRequest,
      response.res,
    );

    assert.equal(response.getStatus(), 200);
    assert.equal(response.getBody()?.success, true);
    assert.equal(response.getBody()?.room.averageFocusScore, 0);
  });

  it('preserves the rounded average for rooms with completed focus sessions in list and detail responses', async () => {
    rooms = [createRoom([92, 80])];
    detailRoom = createRoom([92, 80]);

    const listResponse = createMockResponse();
    await RoomController.getRooms(
      { query: {} } as unknown as AuthenticatedRequest,
      listResponse.res,
    );

    const detailResponse = createMockResponse();
    await RoomController.getRoom(
      { params: { idOrCode: 'room-z31' } } as unknown as AuthenticatedRequest,
      detailResponse.res,
    );

    assert.equal(listResponse.getStatus(), 200);
    assert.equal(listResponse.getBody()?.rooms[0].averageFocusScore, 86);
    assert.equal(detailResponse.getStatus(), 200);
    assert.equal(detailResponse.getBody()?.room.averageFocusScore, 86);
  });

  it('keeps the not-found response unchanged for a missing room detail', async () => {
    detailRoom = null;
    const response = createMockResponse();

    await RoomController.getRoom(
      { params: { idOrCode: 'missing-room' } } as unknown as AuthenticatedRequest,
      response.res,
    );

    assert.equal(response.getStatus(), 404);
    assert.equal(response.getBody()?.success, false);
  });
});
