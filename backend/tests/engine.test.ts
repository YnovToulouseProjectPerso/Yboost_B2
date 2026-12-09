import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { engine } from '../src/services/engine.ts';
import type { Engine } from '../src/services/game.ts';
import type { GameStore } from '../src/services/game-store.ts';
import { scenario } from '../src/services/scenario.ts';

// No registered rule rolls the die yet: this engine writes each roll in the event text
const rollingEngine: Engine = {
  ...engine,
  applyAction: (state, action, die) => {
    const roll = die();
    const result = engine.applyAction(state, action, die);
    return { ...result, event: { ...result.event, text: String(roll) } };
  },
};

function roomName(roomId: string): string {
  return scenario.rooms.find((room) => room.id === roomId)!.name;
}

describe('game engine', () => {
  test('builds a new game from the scenario', async () => {
    const app = buildApp({ logger: false });
    const startRoom = scenario.rooms.find((room) => room.id === scenario.rules.startRoom)!;

    const game = (await app.inject({ method: 'POST', url: '/api/games' })).json();

    expect(game.currentRoom).toEqual({
      id: startRoom.id,
      name: startRoom.name,
      description: startRoom.description,
      fullySearched: false,
    });
    expect(game.adjacentRooms.map(({ name }: { name: string }) => name)).toEqual(startRoom.adjacent.map(roomName));
    expect(game.presentSuspects.map(({ id }: { id: string }) => id)).toEqual(startRoom.suspects);
    expect(game.presentSuspects[0]).toHaveProperty('role');
    expect(game.lastEvent).toEqual({ type: 'introduction', result: null, text: scenario.introduction });
    expect(game.suspects).toHaveLength(scenario.suspects.length);
  });

  test.each(scenario.rooms.map(({ id }) => id))('shows the room %s with every clue and item', (roomId) => {
    const state = {
      ...engine.createState(1),
      currentRoom: roomId,
      notebook: scenario.clues.map(({ id }) => id),
      items: scenario.items.map(({ id }) => id),
    };

    expect(engine.buildView(state).currentRoom.id).toBe(roomId);
  });

  test('never reveals the culprit nor which clues are evidence', async () => {
    const games: GameStore = new Map();
    const app = buildApp({ logger: false, games });
    const { gameId } = (await app.inject({ method: 'POST', url: '/api/games' })).json();
    games.get(gameId)!.notebook = scenario.clues.map(({ id }) => id);

    const body = (await app.inject({ method: 'GET', url: `/api/games/${gameId}` })).body;

    expect(JSON.parse(body).notebook).toHaveLength(scenario.clues.length);
    for (const secret of ['evidenceAgainst', 'culprit', 'solution', 'motive', scenario.solution.motive]) {
      expect(body).not.toContain(secret);
    }
  });

  test('two games created with the same seed roll the same dice on the same actions', async () => {
    async function playWithSeed(seed: number): Promise<{ rolls: string[]; dieState: number }> {
      const games: GameStore = new Map();
      const seededApp = buildApp({ logger: false, engine: rollingEngine, games });
      const { gameId } = (await seededApp.inject({ method: 'POST', url: '/api/games', payload: { seed } })).json();
      const rolls: string[] = [];
      for (const [version, roomId] of ['cuisine', 'hall', 'ecurie', 'hall'].entries()) {
        const response = await seededApp.inject({
          method: 'POST',
          url: `/api/games/${gameId}/move`,
          payload: { version, roomId },
        });
        rolls.push(response.json().event.text);
      }
      return { rolls, dieState: games.get(gameId)!.dieState };
    }

    const first = await playWithSeed(421337);
    const second = await playWithSeed(421337);
    const other = await playWithSeed(7);

    expect(first.rolls).toEqual(second.rolls);
    expect(first.rolls).not.toEqual(other.rolls);
    expect(first.dieState).toBe(4);
  });
});
