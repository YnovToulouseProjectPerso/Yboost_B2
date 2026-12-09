import type { FastifyPluginAsync } from 'fastify';
import { actionBody, actionResponses } from '../schemas/game.ts';
import type { Engine } from '../services/game.ts';
import type { GameStore } from '../services/game-store.ts';
import { runAction } from '../services/run-action.ts';

const gameIdParams = {
  type: 'object',
  required: ['gameId'],
  properties: { gameId: { type: 'string' } },
} as const;

const searchBody = {
  ...actionBody(),
  additionalProperties: false,
} as const;

const searchRoutes: FastifyPluginAsync<{ engine: Engine; games: GameStore }> = async (app, { engine, games }) => {
  app.post<{ Params: { gameId: string }; Body: { version: number } }>(
    '/games/:gameId/search',
    {
      schema: {
        tags: ['games'],
        summary: 'Fouiller la pièce actuelle',
        params: gameIdParams,
        body: searchBody,
        response: actionResponses,
      },
    },
    async (request) => runAction(engine, games, request.params.gameId, request.body.version, { type: 'search' }),
  );
};

export default searchRoutes;
