import type { TaskType } from '../systems/trial/types';
import type { GameConfigV2 } from './types';
import { game1Config } from './game1Config';
import { game2Config } from './game2Config';
import { game3Config } from './game3Config';

export const gameRegistry: Record<TaskType, GameConfigV2> = {
    selective: game1Config,
    inhibition: game2Config,
    interference: game3Config,
};

export const GAME_ORDER: TaskType[] = ['selective', 'inhibition', 'interference'];
