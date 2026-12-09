import type { AccuseDefinition } from './accuse.ts';
import type { GameDefinition } from './game-factory.ts';
import type { MoveDefinition } from './move.ts';
import type { SearchDefinition } from './search.ts';
import type { SummaryDefinition } from './summary.ts';

// Provisional definition until the real scenario is loaded (#16, #21): replace this module, not its users
export const scenario: GameDefinition & AccuseDefinition & SummaryDefinition & MoveDefinition & SearchDefinition = {
  rules: { initialActions: 12, startRoom: 'hall', startTime: '1h00', dieThreshold: 3 },
  introduction: '1h00. Un cri traverse l’auberge…',
  rooms: [
    { id: 'hall', name: 'Salle commune', description: 'Le feu crépite encore dans la cheminée.', adjacent: ['cuisine', 'couloir', 'ecurie'], requiredKey: null, searchClues: ['i_bougie'], suspects: ['s_marchand'] },
    { id: 'cuisine', name: 'Cuisine', description: 'Une cuisine encore tiède, odeur de vin épicé.', adjacent: ['hall', 'cellar'], requiredKey: null, searchClues: ['i_gant'], suspects: ['s_servante'] },
    { id: 'cellar', name: 'Cave', description: 'Un escalier humide descend dans l’obscurité.', adjacent: ['cuisine'], requiredKey: null, searchClues: [], suspects: [] },
    { id: 'couloir', name: 'Couloir des chambres', description: 'Une enfilade de portes closes sous un plafond bas.', adjacent: ['hall', 'office'], requiredKey: null, searchClues: [], suspects: [] },
    { id: 'office', name: 'Bureau d’Armand', description: 'Des registres s’empilent sur une table de chêne.', adjacent: ['couloir'], requiredKey: 'key_office', searchClues: ['i_lettre'], suspects: [] },
    { id: 'ecurie', name: 'Écurie', description: 'Les chevaux piaffent dans la paille froide.', adjacent: ['hall'], requiredKey: null, searchClues: ['i_cle'], suspects: [] },
  ],
  suspects: [
    { id: 's_marchand', name: 'Le marchand', role: 'Voyageur de passage' },
    { id: 's_servante', name: 'La servante', role: 'Employée de l’auberge' },
  ],
  clues: [
    { id: 'i_gant', title: 'Gant taché de cire', text: 'Un gant de cuir fin, maculé de cire rouge.', source: 'search', location: 'cuisine', evidenceAgainst: 's_marchand' },
    { id: 'i_lettre', title: 'Lettre de créance déchirée', text: 'Une reconnaissance de dette, déchirée en deux.', source: 'search', location: 'office', evidenceAgainst: 's_marchand' },
    { id: 'i_bougie', title: 'Bougie éteinte', text: 'Une bougie soufflée, la mèche encore tiède.', source: 'search', location: 'hall', evidenceAgainst: null },
    { id: 'i_cle', title: 'Clé sous la selle', text: 'Une clé de laiton glissée sous une selle, avec une étiquette : Bureau.', source: 'search', location: 'ecurie', evidenceAgainst: null, givenItem: 'key_office' },
  ],
  items: [{ id: 'key_office', name: 'Clé du bureau' }],
  solution: {
    culprit: 's_marchand',
    motive: 'Une dette que l’aubergiste menaçait de révéler.',
    timeline: [
      { time: '23h30', text: 'Le marchand quitte la salle commune.' },
      { time: '0h45', text: 'Il rejoint l’aubergiste dans le bureau.' },
    ],
  },
};
