import pino from 'pino';
import pretty from 'pino-pretty';
import { env } from './env.js';

function makeLogger() {
  const base = {
    app: 'esenziat-server',
    env: env.ESENZIAT_ENV,
    node_env: env.NODE_ENV,
  };

  if (env.NODE_ENV === 'production' || process.env.ESENZIAT_LOG_JSON === '1') {
    return pino({ level: env.NODE_ENV === 'test' ? 'silent' : 'info', base });
  }

  const prettyOptions = {
    translateTime: 'SYS:standard',
    ignore: 'pid,hostname',
    colorize: true,
  };

  return pino(
    {
      level: 'debug',
      base,
      transport: {
        target: 'pino-pretty',
        options: prettyOptions,
      },
    },
    pretty(),
  );
}

export const logger = makeLogger();
