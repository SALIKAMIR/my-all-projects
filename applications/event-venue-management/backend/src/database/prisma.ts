import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

export const prisma = new PrismaClient({
  log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
});

export type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
