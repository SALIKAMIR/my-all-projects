import { getEnv } from '@esenziat/config';
export const env = getEnv();
export type Env = typeof env;
