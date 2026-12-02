import { DomainError } from './domain-error.ts';
import type { Action, Die, GameEvent, GameState } from './game.ts';

// Parts of the scenario definition needed by the search (docs/05)
export type SearchDefinition = {
  // searchClues are clue ids, in the order the player finds them
  rooms: { id: string; searchClues: string[] }[];
  clues: { id: string; text: string; givenItem?: string | null }[];
  rules: { dieThreshold: number };
};

export type SearchAction = Extract<Action, { type: 'search' }>;

// Search the current room. The status, time, version and log are handled by the engine.
export function search(
  definition: SearchDefinition,
  state: GameState,
  _action: SearchAction,
  die: Die,
): { state: GameState; event: GameEvent } {
  const room = definition.rooms.find((candidate) => candidate.id === state.currentRoom);
  if (!room) {
    // A broken state or scenario, not a player refusal
    throw new Error(`La pièce "${state.currentRoom}" est absente de la définition.`);
  }

  const progress = state.searches[room.id] ?? { found: 0, previousFailure: false };

  // Every check happens before any change (INV-02)
  if (progress.found >= room.searchClues.length) {
    throw new DomainError('ROOM_EXHAUSTED', 'Vous avez déjà fouillé cette pièce de fond en comble.');
  }

  // After a failure the next search succeeds without rolling the die (INV-07)
  const succeeds = progress.previousFailure || die() >= definition.rules.dieThreshold;

  // Never change the received state
  const newState = structuredClone(state);

  if (!succeeds) {
    newState.searches[room.id] = { found: progress.found, previousFailure: true };
    return {
      state: newState,
      event: { type: 'search', result: 'failure', text: 'Vous fouillez la pièce sans rien trouver.' },
    };
  }

  const clueId = room.searchClues[progress.found];
  const clue = definition.clues.find((candidate) => candidate.id === clueId);
  if (!clue) {
    throw new Error(`L’indice "${clueId}" de la pièce "${room.id}" est absent de la définition.`);
  }

  newState.notebook.push(clue.id);
  newState.searches[room.id] = { found: progress.found + 1, previousFailure: false };

  const obtainedItems: string[] = [];
  if (clue.givenItem && !newState.items.includes(clue.givenItem)) {
    newState.items.push(clue.givenItem);
    obtainedItems.push(clue.givenItem);
  }

  return {
    state: newState,
    event: { type: 'search', result: 'success', text: clue.text, obtainedClues: [clue.id], obtainedItems },
  };
}
