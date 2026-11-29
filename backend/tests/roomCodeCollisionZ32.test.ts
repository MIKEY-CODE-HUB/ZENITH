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
    getHeader() { return undefined; },
    setHeader() { return this; },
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

function roomCodeConflict() {
  const error: any = new Error('Unique constraint failed on the fields: (roomCode)');
  error.code = 'P2002';
  error.meta = { target: ['roomCode'] };
  return error;
}

function createRequest(body: Record<string, unknown> = { name: 'Focus Lab' }) {
  return {
    user: { userId: 'user-z32', username: 'room_code_test' },
    body,
  } as unknown as AuthenticatedRequest;
}

describe('Z-32: Room Code Collision Retry (Isolated In-Memory Store)', () => {
  let roomCreateCalls: any[];
  let participantCreateCalls: any[];
  let originalRoomDescriptor: PropertyDescriptor | undefined;
  let originalParticipantDescriptor: PropertyDescriptor | undefined;
  let originalTransactionDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    roomCreateCalls = [];
    participantCreateCalls = [];
    originalRoomDescriptor = Object.getOwnPropertyDescriptor(prisma, 'room');
    originalParticipantDescriptor = Object.getOwnPropertyDescriptor(prisma, 'roomParticipant');
    originalTransactionDescriptor = Object.getOwnPropertyDescriptor(prisma, '$transaction');

    Object.defineProperty(prisma, 'room', {
      value: {
        create: async (args: any) => {
          roomCreateCalls.push(args);
          return { id: 'room-z32', roomCode: args.data.roomCode, creatorId: 'user-z32' };
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'roomParticipant', {
      value: {
        create: async (args: any) => {
          participantCreateCalls.push(args);
          return { id: 'participant-z32', ...args.data };
        },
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
    if (originalParticipantDescriptor) Object.defineProperty(prisma, 'roomParticipant', originalParticipantDescriptor);
    else delete (prisma as any).roomParticipant;
    if (originalTransactionDescriptor) Object.defineProperty(prisma, '$transaction', originalTransactionDescriptor);
    else delete (prisma as any).$transaction;
  });

  it('retries manual room creation with a fresh code after a roomCode collision', async () => {
    const generatedValues = [0, 0.5];
    mock.method(Math, 'random', () => generatedValues.shift() ?? 0.75);
    mock.method(console, 'error', () => {});

    Object.defineProperty(prisma, 'room', {
      value: {
        create: async (args: any) => {
          roomCreateCalls.push(args);
          if (roomCreateCalls.length === 1) throw roomCodeConflict();
          return { id: 'room-z32-success', roomCode: args.data.roomCode, creatorId: 'user-z32' };
        },
      },
      configurable: true,
      writable: true,
    });

    const response = createMockResponse();
    await RoomController.createRoom(createRequest(), response.res);

    assert.equal(response.getStatus(), 201);
    assert.equal(roomCreateCalls.length, 2);
    assert.notEqual(roomCreateCalls[0].data.roomCode, roomCreateCalls[1].data.roomCode);
    assert.equal(response.getBody()?.room.roomCode, roomCreateCalls[1].data.roomCode);
    // Creating a room does not admit the host; admission occurs through the join flow.
    assert.equal(participantCreateCalls.length, 0);
  });

  it('does not retry unique constraint errors unrelated to roomCode', async () => {
    mock.method(console, 'error', () => {});
    const unrelatedError: any = new Error('Unique constraint failed on the fields: (name)');
    unrelatedError.code = 'P2002';
    unrelatedError.meta = { target: ['name'] };

    Object.defineProperty(prisma, 'room', {
      value: {
        create: async () => {
          roomCreateCalls.push({});
          throw unrelatedError;
        },
      },
      configurable: true,
      writable: true,
    });

    const response = createMockResponse();
    await RoomController.createRoom(createRequest(), response.res);

    assert.equal(response.getStatus(), 500);
    assert.equal(roomCreateCalls.length, 1);
    assert.equal(participantCreateCalls.length, 0);
  });

  it('stops manual room creation after five roomCode collisions', async () => {
    mock.method(Math, 'random', () => 0.4);
    mock.method(console, 'error', () => {});

    Object.defineProperty(prisma, 'room', {
      value: {
        create: async () => {
          roomCreateCalls.push({});
          throw roomCodeConflict();
        },
      },
      configurable: true,
      writable: true,
    });

    const response = createMockResponse();
    await RoomController.createRoom(createRequest(), response.res);

    assert.equal(response.getStatus(), 500);
    assert.equal(roomCreateCalls.length, 5);
    assert.equal(participantCreateCalls.length, 0);
  });

  it('restarts the full allocation transaction after a roomCode collision', async () => {
    const generatedValues = [0, 0.5];
    mock.method(Math, 'random', () => generatedValues.shift() ?? 0.75);
    const participant = {
      id: 'participant-z32',
      roomId: 'room-z32-allocated',
      userId: 'user-z32',
      role: 'HOST',
      status: 'ACTIVE',
      user: { id: 'user-z32', name: 'Test User', username: 'room_code_test', avatarUrl: null },
    };
    const tx = {
      $executeRaw: async () => 0,
      room: {
        findMany: async () => [],
        count: async () => 0,
        create: async (args: any) => {
          roomCreateCalls.push(args);
          if (roomCreateCalls.length === 1) throw roomCodeConflict();
          return {
            id: 'room-z32-allocated',
            roomCode: args.data.roomCode,
            creatorId: 'user-z32',
            participants: [],
          };
        },
      },
      roomParticipant: {
        findFirst: async () => null,
        updateMany: async () => ({ count: 0 }),
        count: async () => 0,
        upsert: async () => participant,
        findMany: async () => [participant],
      },
      roomRestriction: {
        findMany: async () => [],
      },
    };
    let transactionCalls = 0;
    Object.defineProperty(prisma, '$transaction', {
      value: async (callback: (transaction: any) => Promise<any>) => {
        transactionCalls++;
        return callback(tx);
      },
      configurable: true,
      writable: true,
    });

    const response = createMockResponse();
    await RoomController.allocateRoom(createRequest({ category: 'EDUCATION' }), response.res);

    assert.equal(response.getStatus(), 200);
    assert.equal(transactionCalls, 2);
    assert.equal(roomCreateCalls.length, 2);
    assert.notEqual(roomCreateCalls[0].data.roomCode, roomCreateCalls[1].data.roomCode);
    assert.equal(response.getBody()?.room.roomCode, roomCreateCalls[1].data.roomCode);
    assert.equal(response.getBody()?.isNew, true);
    assert.equal(response.getBody()?.alreadyMember, false);
  });

  it('limits automatic allocation retries to five transactions', async () => {
    mock.method(Math, 'random', () => 0.25);
    mock.method(console, 'error', () => {});
    const tx = {
      $executeRaw: async () => 0,
      room: {
        findMany: async () => [],
        count: async () => 0,
        create: async () => {
          roomCreateCalls.push({});
          throw roomCodeConflict();
        },
      },
      roomParticipant: {
        findFirst: async () => null,
        updateMany: async () => ({ count: 0 }),
      },
      roomRestriction: {
        findMany: async () => [],
      },
    };
    let transactionCalls = 0;
    Object.defineProperty(prisma, '$transaction', {
      value: async (callback: (transaction: any) => Promise<any>) => {
        transactionCalls++;
        return callback(tx);
      },
      configurable: true,
      writable: true,
    });

    const response = createMockResponse();
    await RoomController.allocateRoom(createRequest({ category: 'EDUCATION' }), response.res);

    assert.equal(response.getStatus(), 500);
    assert.equal(transactionCalls, 5);
    assert.equal(roomCreateCalls.length, 5);
  });
});
