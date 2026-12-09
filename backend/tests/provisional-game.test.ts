import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { engine } from '../src/services/engine.ts';
import type { Engine } from '../src/services/game.ts';

// Every roll fails: each search needs a second try, the worst case for the player
const worstDiceEngine: Engine = {
  ...engine,
  createDie: (_seed, position) => ({ die: () => 1, position: () => position }),
};

// The shortest path of the provisional scenario: key in the stable, glove in the kitchen, letter in the office.
// With the worst dice it takes exactly the 12 actions of the game.
const route: ({ move: string } | { search: true })[] = [
  { move: 'ecurie' }, { search: true },
  { move: 'hall' }, { move: 'cuisine' }, { search: true },
  { move: 'hall' }, { move: 'couloir' }, { move: 'office' }, { search: true },
];

async function playToAccusation(app: ReturnType<typeof buildApp>, seed: number) {
  let game = (await app.inject({ method: 'POST', url: '/api/games', payload: { seed } })).json();

  async function act(path: string, payload: object) {
    const response = await app.inject({
      method: 'POST',
      url: `/api/games/${game.gameId}/${path}`,
      payload: { version: game.version, ...payload },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    game = body.game;
    return body.event;
  }

  for (const step of route) {
    if ('move' in step) {
      await act('move', { roomId: step.move });
    } else if ((await act('search', {})).result === 'failure') {
      await act('search', {});
    }
  }

  const event = await act('accuse', { suspectId: 's_marchand', evidence: ['i_gant', 'i_lettre'] });
  return { event, game };
}

describe('provisional scenario', () => {
  test('can be won through the API with the worst dice', async () => {
    const { event, game } = await playToAccusation(buildApp({ logger: false, engine: worstDiceEngine }), 1);

    expect(event.result).toBe('victory');
    expect(game).toMatchObject({ status: 'victory', remainingActions: 0 });
    expect(game.items).toEqual([{ id: 'key_office', name: 'Clé du bureau' }]);
  });

  test.each([1, 2, 3, 4, 5])('can be won through the API with the seeded dice of seed %i', async (seed) => {
    const { event } = await playToAccusation(buildApp({ logger: false }), seed);

    expect(event.result).toBe('victory');
  });
});
