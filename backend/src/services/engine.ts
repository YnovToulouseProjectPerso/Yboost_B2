import { applyAction } from './apply-action.ts';
import { createDie } from './die.ts';
import { buildView, createState } from './game-factory.ts';
import type { Engine } from './game.ts';
import { scenario } from './scenario.ts';

export const engine: Engine = {
  createState: (seed) => createState(scenario, seed),
  buildView: (state) => buildView(scenario, state),
  createDie,
  applyAction,
};
