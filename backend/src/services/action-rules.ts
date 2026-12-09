import { accuse } from './accuse.ts';
import type { Action, Die, GameEvent, GameState } from './game.ts';
import { move } from './move.ts';
import { scenario } from './scenario.ts';
import { search } from './search.ts';

export type ActionRule = (
  state: GameState,
  action: Action,
  die: Die,
) => { state: GameState; event: GameEvent };

export const actionRules: Partial<Record<Action['type'], ActionRule>> = {
  move: (state, action, die) => move(scenario, state, action as Extract<Action, { type: 'move' }>, die),
  search: (state, action, die) => search(scenario, state, action as Extract<Action, { type: 'search' }>, die),
  accuse: (state, action, die) => accuse(scenario, state, action as Extract<Action, { type: 'accuse' }>, die),
};
