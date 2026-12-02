import { describe, it, expect } from 'vitest';

import { riggedDie } from '../src/services/die.ts';
import { DomainError } from '../src/services/domain-error.ts';
import type { GameState } from '../src/services/game.ts';
import { search, type SearchAction, type SearchDefinition } from '../src/services/search.ts';

// Fictional example definition (format of docs/05, never the real scenario):
// room a holds two clues (the second gives an item), room b one clue that gives the same item, room c none.
const definition: SearchDefinition = {
  rooms: [
    { id: 'a', searchClues: ['i_a1', 'i_a2'] },
    { id: 'b', searchClues: ['i_b1'] },
    { id: 'c', searchClues: [] },
  ],
  clues: [
    { id: 'i_a1', text: 'Indice A1.', givenItem: null },
    { id: 'i_a2', text: 'Indice A2.', givenItem: 'key_c' },
    { id: 'i_b1', text: 'Indice B1.', givenItem: 'key_c' },
  ],
  rules: { dieThreshold: 3 },
};

const action: SearchAction = { type: 'search' };

// Game state built by hand in the format of docs/05
function createState(overrides: Partial<GameState> = {}): GameState {
  return {
    gameId: 'g_test',
    seed: 1,
    dieState: 0,
    version: 0,
    status: 'in_progress',
    remainingActions: 12,
    currentRoom: 'a',
    unlockedRooms: [],
    items: [],
    notebook: [],
    searches: {},
    obtainedRevelations: [],
    interrogationsDone: [],
    accusation: null,
    log: [{ version: 0, type: 'introduction', result: null, text: 'Intro' }],
    ...overrides,
  };
}

describe('search rule', () => {
  it('adds the first clue of the room to the notebook on a die of 3', () => {
    const { state, event } = search(definition, createState(), action, riggedDie([3]));

    expect(state.notebook).toEqual(['i_a1']);
    expect(state.searches.a).toEqual({ found: 1, previousFailure: false });
    expect(event).toEqual({
      type: 'search',
      result: 'success',
      text: 'Indice A1.',
      obtainedClues: ['i_a1'],
      obtainedItems: [],
    });
  });

  it('fails on a die of 1 or 2 and remembers the failure without touching the notebook', () => {
    for (const value of [1, 2]) {
      const { state, event } = search(definition, createState(), action, riggedDie([value]));

      expect(state.notebook).toEqual([]);
      expect(state.searches.a).toEqual({ found: 0, previousFailure: true });
      expect(event.result).toBe('failure');
      expect(event.obtainedClues).toBeUndefined();
    }
  });

  it('reads the success threshold from the definition', () => {
    const strict = { ...definition, rules: { dieThreshold: 5 } };

    expect(search(strict, createState(), action, riggedDie([4])).event.result).toBe('failure');
    expect(search(strict, createState(), action, riggedDie([5])).event.result).toBe('success');
  });

  it('succeeds without rolling the die after a failure (INV-07)', () => {
    const failed = search(definition, createState(), action, riggedDie([1])).state;

    // An empty rigged die throws if it is asked for a roll
    const { state, event } = search(definition, failed, action, riggedDie([]));

    expect(event.result).toBe('success');
    expect(state.notebook).toEqual(['i_a1']);
    expect(state.searches.a).toEqual({ found: 1, previousFailure: false });
  });

  it('rolls the die again once the guaranteed success is used', () => {
    const state = createState({ searches: { a: { found: 1, previousFailure: false } }, notebook: ['i_a1'] });

    expect(search(definition, state, action, riggedDie([1])).event.result).toBe('failure');
  });

  it('consumes exactly one roll per search, and none for a guaranteed success', () => {
    const die = riggedDie([1, 6]);

    const failed = search(definition, createState(), action, die).state;
    const guaranteed = search(definition, failed, action, die).state;
    const next = search(definition, guaranteed, action, die);

    expect(next.event.result).toBe('success');
    expect(next.state.notebook).toEqual(['i_a1', 'i_a2']);
  });

  it('gives the clues in the order of the definition (INV-06)', () => {
    const first = search(definition, createState(), action, riggedDie([6])).state;
    const second = search(definition, first, action, riggedDie([6])).state;

    expect(second.notebook).toEqual(['i_a1', 'i_a2']);
    expect(second.searches.a.found).toBe(2);
  });

  it('adds the item given by a clue', () => {
    const state = createState({ searches: { a: { found: 1, previousFailure: false } }, notebook: ['i_a1'] });

    const result = search(definition, state, action, riggedDie([6]));

    expect(result.state.items).toEqual(['key_c']);
    expect(result.event.obtainedItems).toEqual(['key_c']);
  });

  it('never adds an item twice when it is already owned', () => {
    const state = createState({ currentRoom: 'b', items: ['key_c'] });

    const result = search(definition, state, action, riggedDie([6]));

    expect(result.state.items).toEqual(['key_c']);
    expect(result.event.obtainedItems).toEqual([]);
    expect(result.state.notebook).toEqual(['i_b1']);
  });

  it('keeps the progress of each room separate', () => {
    const inA = search(definition, createState(), action, riggedDie([1])).state;
    const inB = search(definition, { ...inA, currentRoom: 'b' }, action, riggedDie([3]));

    expect(inB.state.searches.a).toEqual({ found: 0, previousFailure: true });
    expect(inB.state.searches.b).toEqual({ found: 1, previousFailure: false });
  });

  it('refuses an exhausted room and leaves the state untouched (INV-02)', () => {
    const state = createState({
      notebook: ['i_a1', 'i_a2'],
      items: ['key_c'],
      searches: { a: { found: 2, previousFailure: false } },
    });
    const before = structuredClone(state);

    try {
      search(definition, state, action, riggedDie([]));
      throw new Error('Expected a DomainError');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe('ROOM_EXHAUSTED');
      expect((error as DomainError).message).toBe('Vous avez déjà fouillé cette pièce de fond en comble.');
    }

    expect(state).toEqual(before);
  });

  it('refuses a room without any search clue, without rolling the die', () => {
    const state = createState({ currentRoom: 'c' });

    expect(() => search(definition, state, action, riggedDie([]))).toThrow(DomainError);
  });

  it('does not modify the received state', () => {
    const state = createState();
    const before = structuredClone(state);

    search(definition, state, action, riggedDie([3]));
    search(definition, state, action, riggedDie([1]));

    expect(state).toEqual(before);
  });

  it('does not touch the status, time, version or log', () => {
    const { state } = search(definition, createState(), action, riggedDie([3]));

    expect(state.status).toBe('in_progress');
    expect(state.remainingActions).toBe(12);
    expect(state.version).toBe(0);
    expect(state.log).toHaveLength(1);
  });
});
