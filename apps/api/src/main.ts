import { resolve } from 'node:path';
import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';

const LEVELS: LogLevel[] = ['verbose', 'debug', 'log', 'warn', 'error', 'fatal'];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const isProd = config.get('NODE_ENV', { infer: true }) === 'production';
  const level = config.get('LOG_LEVEL', { infer: true });
  app.useLogger(
    new ConsoleLogger({
      json: isProd,
      colors: !isProd,
      logLevels: LEVELS.slice(LEVELS.indexOf(level)),
    }),
  );
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  app.use(helmet());
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  app.use(cookieParser());

  if (config.get('STORAGE_DRIVER', { infer: true }) === 'local') {
    const root = resolve(config.get('STORAGE_LOCAL_ROOT', { infer: true }));

    app.use(
      '/media',
      express.static(root, {
        fallthrough: false,
        immutable: true,
        maxAge: '1y',
        index: false,
        setHeaders(response) {
          response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        },
      }),
    );
  }

  const origins = config
    .get('CORS_ORIGIN', { infer: true })
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (origins.length > 0) app.enableCors({ origin: origins, credentials: true });
  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}

await bootstrap();
