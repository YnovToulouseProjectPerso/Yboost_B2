import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import type { GameState } from '../src/services/game.ts';
import type { GameStore } from '../src/services/game-store.ts';

// Provisional scenario: the hall hides i_bougie, the cuisine i_gant, the cellar nothing.
// Seeded dice: seed 1 rolls 4 first; seed 3 rolls 1, then 5 (a failure needs 1 or 2).
async function setup(seed: number, changes: Partial<GameState> = {}) {
  const games: GameStore = new Map();
  const app = buildApp({ logger: false, games });
  const { gameId } = (await app.inject({ method: 'POST', url: '/api/games', payload: { seed } })).json();
  Object.assign(games.get(gameId)!, changes);
  return { app, games, gameId: gameId as string };
}

type App = Awaited<ReturnType<typeof setup>>['app'];

function search(app: App, gameId: string, payload: object) {
  return app.inject({ method: 'POST', url: `/api/games/${gameId}/search`, payload });
}

async function playSearchesWithSeed(seed: number) {
  const { app, games, gameId } = await setup(seed);
  const events = [];
  events.push((await search(app, gameId, { version: 0 })).json().event);
  events.push((await search(app, gameId, { version: 1 })).json().event);
  await app.inject({ method: 'POST', url: `/api/games/${gameId}/move`, payload: { version: 2, roomId: 'cuisine' } });
  events.push((await search(app, gameId, { version: 3 })).json().event);
  return { events, state: games.get(gameId)! };
}

describe('POST /api/games/:gameId/search', () => {
  test('finds the first clue of the room and uses one action', async () => {
    const { app, gameId } = await setup(1);

    const response = await search(app, gameId, { version: 0 });
    const { event, game } = response.json();

    expect(response.statusCode).toBe(200);
    expect(event).toMatchObject({ type: 'search', result: 'success', obtainedClues: ['i_bougie'] });
    expect(game).toMatchObject({ version: 1, remainingActions: 11, time: '1h30' });
    expect(game.notebook.map(({ id }: { id: string }) => id)).toEqual(['i_bougie']);
    expect(game.currentRoom.fullySearched).toBe(true);
  });

  test('answers a failed search with a 200 failure, then succeeds without rolling the die', async () => {
    const { events, state } = await playSearchesWithSeed(3);

    expect(events.map(({ result }) => result)).toEqual(['failure', 'success', 'success']);
    expect(events[1].obtainedClues).toEqual(['i_bougie']);
    expect(events[2].obtainedClues).toEqual(['i_gant']);
    expect(state).toMatchObject({ version: 4, remainingActions: 8, dieState: 2 });
  });

  test('two games created with the same seed get the same events', async () => {
    const first = await playSearchesWithSeed(3);
    const second = await playSearchesWithSeed(3);
    const other = await playSearchesWithSeed(1);

    expect(first.events).toEqual(second.events);
    expect(first.state.notebook).toEqual(second.state.notebook);
    expect(first.events).not.toEqual(other.events);
  });

  test.each([
    ['a room already searched', { searches: { hall: { found: 1, previousFailure: false } }, notebook: ['i_bougie'] }],
    ['a room with nothing to find', { currentRoom: 'cellar' }],
  ])('refuses %s with 409 ROOM_EXHAUSTED and the unchanged game', async (_label, changes) => {
    const { app, games, gameId } = await setup(1, changes);
    const before = structuredClone(games.get(gameId));

    const response = await search(app, gameId, { version: 0 });
    const body = response.json();

    expect(response.statusCode).toBe(409);
    expect(body.error).toEqual({ code: 'ROOM_EXHAUSTED', message: expect.any(String) });
    expect(body.game).toMatchObject({ version: 0, remainingActions: 12 });
    expect(games.get(gameId)).toEqual(before);
  });

  test('shows a room with nothing to find as fully searched', async () => {
    const { app, gameId } = await setup(1, { currentRoom: 'cellar' });

    const game = (await app.inject({ method: 'GET', url: `/api/games/${gameId}` })).json();

    expect(game.currentRoom).toMatchObject({ id: 'cellar', fullySearched: true });
  });

  test('refuses a wrong version with 409 STALE_VERSION and the unchanged state', async () => {
    const { app, games, gameId } = await setup(1);
    const before = structuredClone(games.get(gameId));

    const response = await search(app, gameId, { version: 3 });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('STALE_VERSION');
    expect(response.json().game.version).toBe(0);
    expect(games.get(gameId)).toEqual(before);
  });

  test.each([
    ['a missing version', {}],
    ['a version that is not an integer', { version: 'zero' }],
  ])('refuses %s with 400 INVALID_REQUEST and the unchanged state', async (_label, payload) => {
    const { app, games, gameId } = await setup(1);
    const before = structuredClone(games.get(gameId));

    const response = await search(app, gameId, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('INVALID_REQUEST');
    expect(games.get(gameId)).toEqual(before);
  });

  // Same as the move route: Fastify's default Ajv options strip the fields that additionalProperties: false does not allow
  test('ignores an extra field instead of passing it to the engine', async () => {
    const { app, gameId } = await setup(1);

    const response = await search(app, gameId, { version: 0, remainingActions: 99 });

    expect(response.statusCode).toBe(200);
    expect(response.json().game.remainingActions).toBe(11);
  });

  test('returns 404 GAME_NOT_FOUND for an unknown game', async () => {
    const { app } = await setup(1);

    const response = await search(app, 'p_unknown', { version: 0 });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('GAME_NOT_FOUND');
  });
});
