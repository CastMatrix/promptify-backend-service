import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import type { Express } from 'express';
import { io as connect, type Socket as ClientSocket } from 'socket.io-client';
import { seedRbac } from '@/database/seed-data/rbac';
import type { AppContainer } from '@/app/container';
import { createRealtimeServer } from '@/app/realtime/create-realtime-server';
import { getTestApp, resetDatabase } from '../helpers/test-app';
import { registerUser } from '../helpers/auth';

const AUDIO = Buffer.from('fake-m4a-bytes-for-a-voice-message');
const PHOTO = Buffer.from('fake-jpeg-bytes');

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

async function accessToken(app: Express, email: string, name: string): Promise<string> {
  const registered = await registerUser(app, email, name);
  expect(registered.status).toBe(201);
  return registered.body.data.accessToken as string;
}

async function linkedCouple(app: Express, prefix: string) {
  const asha = await accessToken(app, `${prefix}-asha@example.com`, 'Asha');
  const ben = await accessToken(app, `${prefix}-ben@example.com`, 'Ben');
  const created = await request(app).post('/api/v1/couples').set(bearer(asha));
  const joined = await request(app)
    .post('/api/v1/couples/join')
    .set(bearer(ben))
    .send({ code: created.body.data.inviteCode as string });
  expect(joined.status).toBe(200);
  return { asha, ben };
}

async function upload(
  app: Express,
  token: string,
  purpose: string,
  contentType: string,
  bytes: Buffer,
): Promise<string> {
  const ticket = await request(app)
    .post('/api/v1/vinyl/uploads')
    .set(bearer(token))
    .send({ purpose, contentType, sizeBytes: bytes.length });
  expect(ticket.status).toBe(201);
  const put = await request(app)
    .put(ticket.body.data.uploadUrl as string)
    .set(ticket.body.data.headers as Record<string, string>)
    .send(bytes);
  expect(put.status).toBe(200);
  return ticket.body.data.key as string;
}

async function sentRecord(app: Express, asha: string) {
  const audioKey = await upload(app, asha, 'track-audio', 'audio/mp4', AUDIO);
  const created = await request(app)
    .post('/api/v1/vinyl/records')
    .set(bearer(asha))
    .send({ title: 'When I Miss You', labelColor: '#e9b7c9', revealMessage: 'Check the drawer' });
  const recordId = created.body.data.id as string;
  const withTrack = await request(app)
    .post(`/api/v1/vinyl/records/${recordId}/tracks`)
    .set(bearer(asha))
    .send({ side: 'A', title: 'Hello you', audioKey, durationMs: 42_000 });
  expect(withTrack.status).toBe(201);
  const sent = await request(app).post(`/api/v1/vinyl/records/${recordId}/send`).set(bearer(asha));
  expect(sent.status).toBe(200);
  return { recordId, trackId: withTrack.body.data.sides.A[0].id as string };
}

describe('vinyl records', () => {
  let app: Express;
  let container: AppContainer;

  beforeAll(async () => {
    ({ app, container } = await getTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(container.sequelize);
    await seedRbac(container.sequelize.getQueryInterface());
  });

  it('publishes feature flags without authentication', async () => {
    const response = await request(app).get('/api/v1/app-config');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data.features).toEqual({
      spotify: true,
      vinylRecords: true,
      listenTogether: true,
      locationSharing: false,
    });
    expect(response.body.data.realtime).toEqual({ enabled: true, path: '/socket.io' });
    expect(response.body.data.vinyl.maxTracksPerSide).toBe(4);
  });

  it('makes, sends, plays, and reveals a record', async () => {
    const { asha, ben } = await linkedCouple(app, 'flow');
    const coverKey = await upload(app, asha, 'cover-photo', 'image/jpeg', PHOTO);
    const audioKey = await upload(app, asha, 'track-audio', 'audio/mp4', AUDIO);

    const created = await request(app).post('/api/v1/vinyl/records').set(bearer(asha)).send({
      title: 'When I Miss You',
      labelColor: '#e9b7c9',
      labelText: 'for B',
      coverPhotoKey: coverKey,
      revealMessage: 'Check the drawer',
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      title: 'When I Miss You',
      labelColor: '#E9B7C9',
      status: 'draft',
      direction: 'sent',
      hasReveal: true,
      reveal: { locked: false, message: 'Check the drawer' },
    });
    const recordId = created.body.data.id as string;

    const hidden = await request(app).get(`/api/v1/vinyl/records/${recordId}`).set(bearer(ben));
    expect(hidden.status).toBe(404);

    const tooEarly = await request(app)
      .post(`/api/v1/vinyl/records/${recordId}/send`)
      .set(bearer(asha));
    expect(tooEarly.status).toBe(409);

    const withTrack = await request(app)
      .post(`/api/v1/vinyl/records/${recordId}/tracks`)
      .set(bearer(asha))
      .send({ side: 'A', title: 'Hello you', audioKey, durationMs: 42_000 });
    expect(withTrack.status).toBe(201);
    expect(withTrack.body.data.sides.A).toHaveLength(1);

    const sent = await request(app)
      .post(`/api/v1/vinyl/records/${recordId}/send`)
      .set(bearer(asha));
    expect(sent.status).toBe(200);
    expect(sent.body.data.status).toBe('sent');

    // The creator may retitle a sent record; the recipient sees the new title.
    const retitled = await request(app)
      .patch(`/api/v1/vinyl/records/${recordId}`)
      .set(bearer(asha))
      .send({ title: 'Changed' });
    expect(retitled.status).toBe(200);
    expect(retitled.body.data.title).toBe('Changed');

    const inbox = await request(app).get('/api/v1/vinyl/records?box=received').set(bearer(ben));
    expect(inbox.status).toBe(200);
    expect(inbox.body.data).toHaveLength(1);
    expect(inbox.body.data[0]).toMatchObject({
      id: recordId,
      direction: 'received',
      from: { name: 'Asha' },
      trackCount: 1,
      totalDurationMs: 42_000,
    });

    const received = await request(app).get(`/api/v1/vinyl/records/${recordId}`).set(bearer(ben));
    expect(received.body.data.reveal).toEqual({ locked: true, message: null, photoUrl: null });
    const audioUrl = received.body.data.sides.A[0].audioUrl as string;
    const audio = await request(app).get(audioUrl).buffer(true);
    expect(audio.status).toBe(200);
    expect(audio.headers['content-type']).toContain('audio/mp4');
    expect(Buffer.from(audio.body as Buffer).equals(AUDIO)).toBe(true);

    const notYours = await request(app)
      .post(`/api/v1/vinyl/records/${recordId}/complete`)
      .set(bearer(asha));
    expect(notYours.status).toBe(409);

    const finished = await request(app)
      .post(`/api/v1/vinyl/records/${recordId}/complete`)
      .set(bearer(ben));
    expect(finished.status).toBe(200);
    expect(finished.body.data.reveal).toEqual({
      locked: false,
      message: 'Check the drawer',
      photoUrl: null,
    });
    expect(finished.body.data.completedAt).not.toBeNull();
  });

  it('checks uploads before they are attached', async () => {
    const { asha } = await linkedCouple(app, 'uploads');

    const wrongType = await request(app)
      .post('/api/v1/vinyl/uploads')
      .set(bearer(asha))
      .send({ purpose: 'track-audio', contentType: 'video/mp4', sizeBytes: 10 });
    expect(wrongType.status).toBe(400);

    const ticket = await request(app)
      .post('/api/v1/vinyl/uploads')
      .set(bearer(asha))
      .send({ purpose: 'track-audio', contentType: 'audio/mp4', sizeBytes: AUDIO.length });
    const oversized = await request(app)
      .put(ticket.body.data.uploadUrl as string)
      .set('Content-Type', 'audio/mp4')
      .send(Buffer.concat([AUDIO, AUDIO]));
    expect(oversized.status).toBe(400);

    const forged = await request(app)
      .put(`${ticket.body.data.uploadUrl as string}x`)
      .set('Content-Type', 'audio/mp4')
      .send(AUDIO);
    expect(forged.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/vinyl/records')
      .set(bearer(asha))
      .send({ title: 'Draft', labelColor: '#112233' });
    const missing = await request(app)
      .post(`/api/v1/vinyl/records/${created.body.data.id as string}/tracks`)
      .set(bearer(asha))
      .send({
        side: 'A',
        title: 'Never uploaded',
        audioKey: ticket.body.data.key,
        durationMs: 5_000,
      });
    expect(missing.status).toBe(400);

    const otherHome = await request(app)
      .post(`/api/v1/vinyl/records/${created.body.data.id as string}/tracks`)
      .set(bearer(asha))
      .send({
        side: 'A',
        title: 'Foreign',
        audioKey:
          'vinyl/00000000-0000-4000-8000-000000000000/track-audio/00000000-0000-4000-8000-000000000001.m4a',
        durationMs: 5_000,
      });
    expect(otherHome.status).toBe(400);
  });

  describe('listen together', () => {
    let server: Server;
    let baseUrl: string;
    const clients: ClientSocket[] = [];

    function open(token: string | null): ClientSocket {
      const socket = connect(baseUrl, {
        path: '/socket.io',
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        auth: token ? { token } : {},
      });
      clients.push(socket);
      return socket;
    }

    function connected(socket: ClientSocket): Promise<void> {
      return new Promise((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
      });
    }

    function next<T>(socket: ClientSocket, event: string): Promise<T> {
      return new Promise((resolve) => socket.once(event, (payload: T) => resolve(payload)));
    }

    beforeAll(async () => {
      server = createServer(app);
      createRealtimeServer(server, container);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterEach(() => {
      for (const socket of clients.splice(0)) {
        socket.disconnect();
      }
    });

    afterAll(async () => {
      container.realtime.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    it('rejects sockets without a valid access token', async () => {
      await expect(connected(open(null))).rejects.toThrow('unauthorized');
      await expect(connected(open('not-a-token'))).rejects.toThrow('unauthorized');
    });

    it('syncs the needle, pause, and presence between partners and resyncs on reconnect', async () => {
      const { asha, ben } = await linkedCouple(app, 'sync');
      const { recordId, trackId } = await sentRecord(app, asha);

      const aSocket = open(asha);
      const bSocket = open(ben);
      await Promise.all([connected(aSocket), connected(bSocket)]);
      const clock = (await aSocket.emitWithAck('time:sync')) as {
        ok: boolean;
        data: { serverTime: number };
      };
      expect(clock.ok).toBe(true);
      expect(Math.abs(clock.data.serverTime - Date.now())).toBeLessThan(5_000);
      await Promise.all([aSocket.emitWithAck('vinyl:sync'), bSocket.emitWithAck('vinyl:sync')]);

      const presence = next<{ recordId: string | null }>(bSocket, 'vinyl:presence');
      await aSocket.emitWithAck('vinyl:listening', { recordId });
      expect((await presence).recordId).toBe(recordId);

      const heard = next<Record<string, unknown>>(bSocket, 'vinyl:play');
      const played = (await aSocket.emitWithAck('vinyl:play', {
        recordId,
        side: 'A',
        trackId,
        positionMs: 0,
      })) as { ok: boolean; data: { revision: number } };
      expect(played.ok).toBe(true);
      const broadcast = await heard;
      expect(broadcast).toMatchObject({
        event: 'vinyl:play',
        recordId,
        trackId,
        status: 'playing',
        positionMs: 0,
        revision: played.data.revision,
      });
      expect(typeof broadcast.startedAt).toBe('number');

      const paused = next<Record<string, unknown>>(aSocket, 'vinyl:pause');
      const pauseAck = (await bSocket.emitWithAck('vinyl:pause', { recordId })) as { ok: boolean };
      expect(pauseAck.ok).toBe(true);
      expect(await paused).toMatchObject({ event: 'vinyl:pause', status: 'paused' });

      bSocket.disconnect();
      const again = open(ben);
      await connected(again);
      const resync = (await again.emitWithAck('vinyl:sync')) as {
        ok: boolean;
        data: { session: { status: string; recordId: string }; partnerListening: boolean };
      };
      expect(resync.ok).toBe(true);
      expect(resync.data.session).toMatchObject({ recordId, status: 'paused' });
      expect(resync.data.partnerListening).toBe(true);

      const rest = await request(app).get('/api/v1/vinyl/session').set(bearer(ben));
      expect(rest.body.data.session).toMatchObject({ recordId, status: 'paused' });
    });

    it('answers invalid commands with an error ack', async () => {
      const { asha } = await linkedCouple(app, 'invalid');
      const { recordId } = await sentRecord(app, asha);
      const socket = open(asha);
      await connected(socket);

      const notStarted = (await socket.emitWithAck('vinyl:pause', { recordId })) as {
        ok: boolean;
        error: { code: string };
      };
      expect(notStarted).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });

      const malformed = (await socket.emitWithAck('vinyl:seek', { recordId })) as {
        ok: boolean;
        error: { code: string };
      };
      expect(malformed).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    });
  });
});
