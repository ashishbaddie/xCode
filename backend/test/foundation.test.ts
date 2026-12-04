import "dotenv/config";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { io as createSocketClient, type Socket } from "socket.io-client";
import type { ApiResponse, CreateMeetingRequest, Meeting } from "@meetbrief/shared";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createSocketServer } from "../src/socket.js";

const prisma = new PrismaClient();

let httpServer: Server;
let ioServer: ReturnType<typeof createSocketServer>;
let baseUrl: string;

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run backend tests.");
  }
  const databaseName = new URL(databaseUrl).pathname.replace(/^\//, "");
  if (!/test/i.test(databaseName) && process.env.ALLOW_DB_RESET !== "1") {
    throw new Error(
      `Refusing to reset non-test database "${databaseName}". Set ALLOW_DB_RESET=1 to override.`,
    );
  }

  await prisma.$connect();

  const app = createApp(prisma, loadConfig());
  httpServer = createServer(app);
  ioServer = createSocketServer(httpServer, prisma);

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(0, "127.0.0.1", () => resolve());
  });

  const address = httpServer.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await ioServer.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Cascades to meetings and transcript segments.
  await prisma.workspace.deleteMany();
});

interface ApiResult<T> {
  status: number;
  body: ApiResponse<T>;
  cookie?: string;
  setCookie: string[];
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  rawBody?: string;
  cookie?: string;
}

const api = async <T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> => {
  const headers: Record<string, string> = {};
  if (options.body !== undefined || options.rawBody !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (options.cookie) {
    headers.cookie = options.cookie;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body:
      options.rawBody !== undefined
        ? options.rawBody
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
  });

  const body = (await response.json()) as ApiResponse<T>;
  const setCookie = response.headers.getSetCookie();
  return {
    status: response.status,
    body,
    cookie: setCookie[0]?.split(";")[0],
    setCookie,
  };
};

const dataOf = <T>(result: ApiResult<T>): T => {
  if (!result.body.success) {
    assert.fail(result.body.error.message);
  }
  return result.body.data;
};

const errorOf = <T>(result: ApiResult<T>): { code: string; message: string } => {
  if (result.body.success) {
    assert.fail("Expected an error response");
  }
  return result.body.error;
};

const createSession = async (): Promise<{ cookie: string; setCookie: string[] }> => {
  const result = await api<{ ready: true }>("/api/session", { method: "POST" });
  assert.equal(result.status, 200);
  assert.equal(dataOf(result).ready, true);
  assert.ok(result.cookie, "session response must set a cookie");
  return { cookie: result.cookie, setCookie: result.setCookie };
};

const createMeeting = async (cookie: string, overrides: Partial<CreateMeetingRequest> = {}): Promise<Meeting> => {
  const result = await api<Meeting>("/api/meetings", {
    method: "POST",
    cookie,
    body: {
      title: "Product planning",
      source: "mic",
      consentAccepted: true,
      ...overrides,
    },
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return dataOf(result);
};

const connectSocket = (cookie?: string): Promise<Socket> =>
  new Promise((resolve, reject) => {
    const socket = createSocketClient(baseUrl, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      timeout: 3000,
      extraHeaders: cookie ? { Cookie: cookie } : undefined,
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });

describe("health", () => {
  test("GET /api/health keeps the foundation response shape", async () => {
    const result = await api<{ status: "ok" }>("/api/health");
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { success: true, data: { status: "ok" } });
  });
});

describe("workspace session", () => {
  test("POST /api/session issues a private workspace cookie", async () => {
    const { cookie, setCookie } = await createSession();
    assert.match(cookie, /^meetbrief_session=/);
    assert.match(setCookie[0], /HttpOnly/i);
    assert.match(setCookie[0], /SameSite=Lax/i);
    assert.match(setCookie[0], /Path=\//i);
  });

  test("a valid session is reused instead of replaced", async () => {
    const { cookie } = await createSession();
    const repeated = await api<{ ready: true }>("/api/session", {
      method: "POST",
      cookie,
    });

    assert.equal(repeated.status, 200);
    assert.equal(dataOf(repeated).ready, true);
    assert.deepEqual(repeated.setCookie, [], "existing valid session must not be rotated");
  });
});

describe("meeting creation", () => {
  test("rejects private routes without a session", async () => {
    const result = await api<Meeting>("/api/meetings");
    assert.equal(result.status, 401);
    assert.equal(errorOf(result).code, "UNAUTHORIZED");
  });

  test("rejects an unknown session cookie", async () => {
    const result = await api<Meeting>("/api/meetings", {
      cookie: "meetbrief_session=not-a-real-token",
    });
    assert.equal(result.status, 401);
    assert.equal(errorOf(result).code, "UNAUTHORIZED");
  });

  test("validates consent, source and title", async () => {
    const { cookie } = await createSession();
    const cases: Array<{ body: unknown; expected: string }> = [
      { body: { title: "No consent", source: "mic", consentAccepted: false }, expected: "consent" },
      { body: { title: "Bad source", source: "screen", consentAccepted: true }, expected: "source" },
      { body: { title: "   ", source: "mic", consentAccepted: true }, expected: "title" },
      { body: { title: "x".repeat(201), source: "mic", consentAccepted: true }, expected: "title" },
      { body: { source: "mic", consentAccepted: true }, expected: "title" },
    ];

    for (const testCase of cases) {
      const result = await api<Meeting>("/api/meetings", {
        method: "POST",
        cookie,
        body: testCase.body,
      });
      assert.equal(result.status, 400, JSON.stringify(testCase.body));
      assert.equal(errorOf(result).code, "INVALID_REQUEST");
      assert.match(errorOf(result).message.toLowerCase(), new RegExp(testCase.expected));
    }
  });

  test("rejects malformed JSON with an API error", async () => {
    const { cookie } = await createSession();
    const result = await api<Meeting>("/api/meetings", {
      method: "POST",
      cookie,
      rawBody: "{",
    });
    assert.equal(result.status, 400);
    assert.equal(errorOf(result).code, "INVALID_REQUEST");
  });

  test("creates a meeting with the shared contract shape", async () => {
    const { cookie } = await createSession();
    const meeting = await createMeeting(cookie, { title: "  Product planning  " });

    assert.equal(meeting.title, "Product planning");
    assert.equal(meeting.status, "created");
    assert.equal(meeting.source, "mic");
    assert.equal(meeting.durationMs, 0);
    assert.equal(meeting.notes, null);
    assert.deepEqual(meeting.transcript, []);
    assert.match(meeting.id, /^[0-9a-f-]{36}$/i);
    assert.equal(new Date(meeting.createdAt).toISOString(), meeting.createdAt);
  });

  test("accepts the tab source", async () => {
    const { cookie } = await createSession();
    const meeting = await createMeeting(cookie, { source: "tab" });
    assert.equal(meeting.source, "tab");
  });
});

describe("meeting retrieval", () => {
  test("returns an owned meeting by id", async () => {
    const { cookie } = await createSession();
    const created = await createMeeting(cookie);

    const result = await api<Meeting>(`/api/meetings/${created.id}`, { cookie });
    assert.equal(result.status, 200);
    assert.deepEqual(dataOf(result), created);
    assert.equal(result.setCookie.length, 0);
  });

  test("does not expose another workspace's meeting", async () => {
    const owner = await createSession();
    const other = await createSession();
    const created = await createMeeting(owner.cookie);

    const result = await api<Meeting>(`/api/meetings/${created.id}`, {
      cookie: other.cookie,
    });
    assert.equal(result.status, 404);
    assert.equal(errorOf(result).code, "MEETING_NOT_FOUND");
  });

  test("returns MEETING_NOT_FOUND for unknown and malformed ids", async () => {
    const { cookie } = await createSession();

    for (const meetingId of ["00000000-0000-4000-8000-000000000000", "not-a-uuid"]) {
      const result = await api<Meeting>(`/api/meetings/${meetingId}`, { cookie });
      assert.equal(result.status, 404);
      assert.equal(errorOf(result).code, "MEETING_NOT_FOUND");
    }
  });

  test("lists only the current workspace's meetings, newest first", async () => {
    const owner = await createSession();
    const other = await createSession();

    const first = await createMeeting(owner.cookie, { title: "First" });
    // Ensure distinct createdAt values for the newest-first assertion.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await createMeeting(owner.cookie, { title: "Second" });
    await createMeeting(other.cookie, { title: "Other workspace" });

    const result = await api<Meeting[]>("/api/meetings", { cookie: owner.cookie });
    assert.equal(result.status, 200);
    const meetings = dataOf(result);
    assert.deepEqual(
      meetings.map((meeting) => meeting.id),
      [second.id, first.id],
    );
  });
});

describe("socket connectivity", () => {
  test("accepts a connection with a valid workspace cookie", async () => {
    const { cookie } = await createSession();
    const socket = await connectSocket(cookie);
    assert.equal(socket.connected, true);
    socket.close();
  });

  test("still accepts the transport without a session for the foundation", async () => {
    const socket = await connectSocket();
    assert.equal(socket.connected, true);
    socket.close();
  });
});
