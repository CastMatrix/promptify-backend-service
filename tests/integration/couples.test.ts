import request from 'supertest';
import type { Express } from 'express';
import { seedRbac } from '@/database/seed-data/rbac';
import type { AppContainer } from '@/app/container';
import { INVITE_CODE_PATTERN } from '@/modules/couples/domain/catalog';
import { getTestApp, resetDatabase } from '../helpers/test-app';
import { registerUser } from '../helpers/auth';

const CODE_PATTERN = INVITE_CODE_PATTERN;

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

async function accessToken(app: Express, email: string, name: string): Promise<string> {
  const registered = await registerUser(app, email, name);
  expect(registered.status).toBe(201);
  return registered.body.data.accessToken as string;
}

const morningDoodle = {
  kind: 'doodle',
  strokes: [
    {
      id: 'stroke-1',
      color: '#ff88aa',
      width: 6,
      points: [
        { x: 12, y: 40 },
        { x: 80, y: 90 },
      ],
    },
  ],
  note: 'Good morning',
};

describe('shared couple home', () => {
  let app: Express;
  let container: AppContainer;

  beforeAll(async () => {
    ({ app, container } = await getTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(container.sequelize);
    await seedRbac(container.sequelize.getQueryInterface());
  });

  it('creates a pending home with a unique server-generated code and an empty doodle list', async () => {
    const aarav = await accessToken(app, 'aarav@example.com', 'Aarav');
    const diya = await accessToken(app, 'diya@example.com', 'Diya');

    const first = await request(app).post('/api/v1/couples').set(bearer(aarav));
    const second = await request(app).post('/api/v1/couples').set(bearer(diya));
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.data.inviteCode).toMatch(CODE_PATTERN);
    expect(second.body.data.inviteCode).toMatch(CODE_PATTERN);
    expect(first.body.data.inviteCode).not.toBe(second.body.data.inviteCode);
    expect(first.body.data.status).toBe('pending');
    expect(first.body.data.doodles).toEqual([]);
    expect(first.body.data.partner).toBeNull();
    expect(first.body.data.you).toMatchObject({ name: 'Aarav', role: 'creator' });
    expect(first.body.meta.pagination).toBeNull();

    const again = await request(app).post('/api/v1/couples').set(bearer(aarav));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('CONFLICT');
  });

  it('lets the creator save a doodle before anyone joins', async () => {
    const aarav = await accessToken(app, 'doodle@example.com', 'Aarav');
    await request(app).post('/api/v1/couples').set(bearer(aarav));
    const saved = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(aarav))
      .send(morningDoodle);
    expect(saved.status).toBe(201);
    expect(saved.body.data.title).toBe('Doodle');
    expect(saved.body.data.kind).toBe('doodle');
    expect(saved.body.data.note).toBe('Good morning');
    expect(saved.body.data.strokes[0].color).toBe('#FF88AA');
    expect(saved.body.data.snap).toBeNull();

    const vault = await request(app)
      .get('/api/v1/couples/current/memories?kind=doodle')
      .set(bearer(aarav));
    expect(vault.status).toBe(200);
    expect(vault.body.data).toHaveLength(1);
    expect(vault.body.meta.pagination).toMatchObject({
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
    });
  });

  it('links the invited user and shows both names and roles', async () => {
    const aarav = await accessToken(app, 'link-a@example.com', 'Aarav');
    const diya = await accessToken(app, 'link-b@example.com', 'Diya');
    const created = await request(app).post('/api/v1/couples').set(bearer(aarav));
    const code = created.body.data.inviteCode as string;

    const joined = await request(app).post('/api/v1/couples/join').set(bearer(diya)).send({ code });
    expect(joined.status).toBe(200);
    expect(joined.body.data.inviteCode).toBeNull();
    expect(joined.body.data.status).toBe('linked');
    expect(joined.body.data.you).toMatchObject({ name: 'Diya', role: 'invited' });
    expect(joined.body.data.partner).toMatchObject({ name: 'Aarav', role: 'creator' });
    expect(joined.body.data.togetherDays).toBe(0);

    const creator = await request(app).get('/api/v1/couples/current').set(bearer(aarav));
    expect(creator.status).toBe(200);
    expect(creator.body.data.inviteCode).toBeNull();
    expect(creator.body.data.you).toMatchObject({ name: 'Aarav', role: 'creator' });
    expect(creator.body.data.partner).toMatchObject({ name: 'Diya', role: 'invited' });

    const titled = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(aarav))
      .send(morningDoodle);
    expect(titled.body.data.title).toBe('Doodle for Diya');

    await request(app).post('/api/v1/couples/current/presence').set(bearer(aarav));
    const seen = await request(app).get('/api/v1/couples/current').set(bearer(diya));
    expect(seen.body.data.presence.partnerOnline).toBe(true);
  });

  it('rejects a wrong code, a used code, and a user who already has a home', async () => {
    const aarav = await accessToken(app, 'join-a@example.com', 'Aarav');
    const diya = await accessToken(app, 'join-b@example.com', 'Diya');
    const kabir = await accessToken(app, 'join-c@example.com', 'Kabir');
    const created = await request(app).post('/api/v1/couples').set(bearer(aarav));
    const code = created.body.data.inviteCode as string;

    const unknown = await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(diya))
      .send({ code: 'ZZZ-999' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');

    const own = await request(app).post('/api/v1/couples/join').set(bearer(aarav)).send({ code });
    expect(own.status).toBe(409);

    const joined = await request(app).post('/api/v1/couples/join').set(bearer(diya)).send({ code });
    expect(joined.status).toBe(200);

    const used = await request(app).post('/api/v1/couples/join').set(bearer(kabir)).send({ code });
    expect(used.status).toBe(409);
    expect(used.body.error.code).toBe('CONFLICT');

    const other = await request(app).post('/api/v1/couples').set(bearer(kabir));
    const taken = await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(aarav))
      .send({ code: other.body.data.inviteCode });
    expect(taken.status).toBe(409);
  });

  it('hides the partner answer until the caller submits, then conflicts on a second submit', async () => {
    const aarav = await accessToken(app, 'qa-a@example.com', 'Aarav');
    const diya = await accessToken(app, 'qa-b@example.com', 'Diya');
    const created = await request(app).post('/api/v1/couples').set(bearer(aarav));
    await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(diya))
      .send({ code: created.body.data.inviteCode });

    const pending = await request(app).get('/api/v1/couples/current/question').set(bearer(aarav));
    expect(pending.status).toBe(200);
    expect(pending.body.data.number).toBe(1);
    expect(pending.body.data.locked).toBe(true);
    expect(pending.body.data.yourAnswer).toBeNull();
    expect(pending.body.data.partnerAnswer).toBeNull();
    expect(pending.body.data.streak).toBe(0);

    const first = await request(app)
      .post('/api/v1/couples/current/question/answers')
      .set(bearer(aarav))
      .send({ answer: 'You hum when you make tea.' });
    expect(first.status).toBe(201);
    expect(first.body.data.locked).toBe(false);
    expect(first.body.data.yourAnswer).toBe('You hum when you make tea.');
    expect(first.body.data.partnerAnswer).toBeNull();
    expect(first.body.data.partnerHasAnswered).toBe(false);

    const locked = await request(app).get('/api/v1/couples/current/question').set(bearer(diya));
    expect(locked.body.data.locked).toBe(true);
    expect(locked.body.data.partnerAnswer).toBeNull();
    expect(locked.body.data.partnerHasAnswered).toBe(true);

    const hidden = await request(app)
      .get('/api/v1/couples/current/memories?kind=qa')
      .set(bearer(diya));
    expect(hidden.body.data[0].note).toBeNull();

    const duplicate = await request(app)
      .post('/api/v1/couples/current/question/answers')
      .set(bearer(aarav))
      .send({ answer: 'A different answer.' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CONFLICT');

    const second = await request(app)
      .post('/api/v1/couples/current/question/answers')
      .set(bearer(diya))
      .send({ answer: '  You steal the blanket.  ' });
    expect(second.status).toBe(201);
    expect(second.body.data.locked).toBe(false);
    expect(second.body.data.yourAnswer).toBe('You steal the blanket.');
    expect(second.body.data.partnerAnswer).toBe('You hum when you make tea.');
    expect(second.body.data.streak).toBe(1);

    const revealed = await request(app).get('/api/v1/couples/current/question').set(bearer(aarav));
    expect(revealed.body.data.partnerAnswer).toBe('You steal the blanket.');
    const visible = await request(app)
      .get('/api/v1/couples/current/memories?kind=qa')
      .set(bearer(diya));
    expect(visible.body.data[0].note).toBe('You hum when you make tea.');
  });

  it('stores a mood on the caller and as a mood memory', async () => {
    const aarav = await accessToken(app, 'mood@example.com', 'Aarav');
    await request(app).post('/api/v1/couples').set(bearer(aarav));
    const updated = await request(app).put('/api/v1/couples/current/mood').set(bearer(aarav)).send({
      emoji: '🥰',
      label: 'Miss u',
      note: 'Thinking of you',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.moods.yours).toEqual({
      emoji: '🥰',
      label: 'Miss u',
      note: 'Thinking of you',
    });
    expect(updated.body.data.moods.partner).toBeNull();

    const memories = await request(app)
      .get('/api/v1/couples/current/memories?kind=mood')
      .set(bearer(aarav));
    expect(memories.body.data[0].title).toBe('🥰 Miss u • Thinking of you');
    expect(memories.body.data[0].note).toBe('Thinking of you');
  });

  it('rejects a snap outside the three presets and a note of 41 characters', async () => {
    const aarav = await accessToken(app, 'snap@example.com', 'Aarav');
    await request(app).post('/api/v1/couples').set(bearer(aarav));

    const snap = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(aarav))
      .send({ kind: 'snap', snapId: 'beach', note: '' });
    expect(snap.status).toBe(400);
    expect(snap.body.error.code).toBe('VALIDATION_ERROR');
    expect(snap.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'body.snapId' })]),
    );

    const note = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(aarav))
      .send({ ...morningDoodle, note: 'x'.repeat(41) });
    expect(note.status).toBe(400);
    expect(note.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'body.note' })]),
    );

    const saved = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(aarav))
      .send({ kind: 'snap', snapId: 'coffee', note: 'Almost there' });
    expect(saved.status).toBe(201);
    expect(saved.body.data.title).toBe('Coffee cup');
    expect(saved.body.data.snap).toEqual({ id: 'coffee', label: 'Coffee cup', color: '#C4A484' });
  });

  it('lets only the partner react, and replaces the previous reaction', async () => {
    const aarav = await accessToken(app, 'react-a@example.com', 'Aarav');
    const diya = await accessToken(app, 'react-b@example.com', 'Diya');
    const created = await request(app).post('/api/v1/couples').set(bearer(aarav));
    const memory = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(aarav))
      .send(morningDoodle);
    const memoryId = memory.body.data.id as string;

    const own = await request(app)
      .post(`/api/v1/couples/current/memories/${memoryId}/reaction`)
      .set(bearer(aarav))
      .send({ emoji: '❤️' });
    expect(own.status).toBe(409);

    await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(diya))
      .send({ code: created.body.data.inviteCode });
    const first = await request(app)
      .post(`/api/v1/couples/current/memories/${memoryId}/reaction`)
      .set(bearer(diya))
      .send({ emoji: '❤️' });
    expect(first.status).toBe(200);
    expect(first.body.data.reaction).toEqual({ emoji: '❤️' });

    const second = await request(app)
      .post(`/api/v1/couples/current/memories/${memoryId}/reaction`)
      .set(bearer(diya))
      .send({ emoji: '🔥' });
    expect(second.status).toBe(200);
    expect(second.body.data.reaction).toEqual({ emoji: '🔥' });
  });

  it('unlinks both people so each can create or join a new home', async () => {
    const aarav = await accessToken(app, 'unlink-a@example.com', 'Aarav');
    const diya = await accessToken(app, 'unlink-b@example.com', 'Diya');
    const created = await request(app).post('/api/v1/couples').set(bearer(aarav));
    await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(diya))
      .send({ code: created.body.data.inviteCode });

    const unlinked = await request(app).delete('/api/v1/couples/current').set(bearer(diya));
    expect(unlinked.status).toBe(200);
    expect(unlinked.body.data).toBeNull();

    const gone = await request(app).get('/api/v1/couples/current').set(bearer(aarav));
    expect(gone.status).toBe(404);
    const again = await request(app).delete('/api/v1/couples/current').set(bearer(diya));
    expect(again.status).toBe(404);

    const next = await request(app).post('/api/v1/couples').set(bearer(diya));
    expect(next.status).toBe(201);
    const rejoined = await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(aarav))
      .send({ code: next.body.data.inviteCode });
    expect(rejoined.status).toBe(200);
    expect(rejoined.body.data.partner.name).toBe('Diya');
    expect(rejoined.body.data.you.name).toBe('Aarav');
  });

  it('returns 404 for current-home routes when the caller has no home', async () => {
    const stranger = await accessToken(app, 'stranger@example.com', 'Kabir');
    const current = await request(app).get('/api/v1/couples/current').set(bearer(stranger));
    expect(current.status).toBe(404);
    expect(current.body.error.code).toBe('NOT_FOUND');

    const memory = await request(app)
      .post('/api/v1/couples/current/memories')
      .set(bearer(stranger))
      .send(morningDoodle);
    expect(memory.status).toBe(404);

    const remove = await request(app).delete('/api/v1/couples/current').set(bearer(stranger));
    expect(remove.status).toBe(404);
  });

  it('counts together days as whole UTC days after the link date', async () => {
    const aarav = await accessToken(app, 'days-a@example.com', 'Aarav');
    const diya = await accessToken(app, 'days-b@example.com', 'Diya');
    const created = await request(app).post('/api/v1/couples').set(bearer(aarav));
    const joined = await request(app)
      .post('/api/v1/couples/join')
      .set(bearer(diya))
      .send({ code: created.body.data.inviteCode });
    expect(joined.body.data.togetherDays).toBe(0);

    await container.sequelize.query(
      `UPDATE homes SET linked_at = NOW() - INTERVAL '3 days' WHERE id = :id`,
      { replacements: { id: joined.body.data.id } },
    );
    const later = await request(app).get('/api/v1/couples/current').set(bearer(aarav));
    expect(later.body.data.togetherDays).toBe(3);
  });

  it('shares one meetup and lists milestones oldest first', async () => {
    const aarav = await accessToken(app, 'plan-a@example.com', 'Aarav');
    await request(app).post('/api/v1/couples').set(bearer(aarav));
    const meetupAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const meetup = await request(app)
      .put('/api/v1/couples/current/meetup')
      .set(bearer(aarav))
      .send({
        title: 'Bengaluru trip',
        meetupAt,
      });
    expect(meetup.status).toBe(200);
    const home = await request(app).get('/api/v1/couples/current').set(bearer(aarav));
    expect(home.body.data.meetup).toEqual({
      title: 'Bengaluru trip',
      meetupAt,
    });

    const first = await request(app)
      .post('/api/v1/couples/current/milestones')
      .set(bearer(aarav))
      .send({ label: 'First visit' });
    expect(first.status).toBe(201);
    await request(app)
      .post('/api/v1/couples/current/milestones')
      .set(bearer(aarav))
      .send({ label: 'Second visit' });
    const list = await request(app).get('/api/v1/couples/current/milestones').set(bearer(aarav));
    expect(list.body.data.map((item: { label: string }) => item.label)).toEqual([
      'First visit',
      'Second visit',
    ]);
    expect(list.body.meta.pagination).toBeNull();
  });

  it('rate limits join attempts for one user', async () => {
    const aarav = await accessToken(app, 'limit-join@example.com', 'Aarav');
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await request(app)
        .post('/api/v1/couples/join')
        .set(bearer(aarav))
        .send({ code: 'ZZZ-999' });
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 10).every((status) => status === 404)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
