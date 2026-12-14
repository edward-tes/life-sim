import type { GameState, GameTables } from '../types';
import { parseGameTables } from '../schema';
import { createNewState, drawBirth, startRun } from '../game';
import { mulberry32 } from '../../core/rng';
import birthJson from '../../../public/data/birth.json';
import careersJson from '../../../public/data/careers.json';
import assetsJson from '../../../public/data/assets.json';
import eventsJson from '../../../public/data/events.json';
import endingsJson from '../../../public/data/endings.json';

export function loadTestTables(): GameTables {
  return parseGameTables({
    birth: birthJson,
    careers: careersJson,
    assets: assetsJson,
    events: eventsJson,
    endings: endingsJson,
  });
}

export function startedState(seed = 1): { tables: GameTables; state: GameState } {
  const tables = loadTestTables();
  const state = createNewState(seed, 0);
  const rng = mulberry32(seed);
  drawBirth(state, tables, rng);
  const result = startRun(state);
  if (!result.ok) throw new Error(result.message);
  return { tables, state };
}
