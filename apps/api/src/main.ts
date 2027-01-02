import { resolve } from 'node:path';
import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { AppConfig } from './platform/config/app-config.js';

const LEVELS: LogLevel[] = ['verbose', 'debug', 'log', 'warn', 'error', 'fatal'];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(AppConfig);
  const isProd = config.isProduction;
  const level = config.http.logLevel;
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

  if (config.storage.driver === 'local') {
    const root = resolve(config.storage.localRoot);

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

  const { corsOrigins, port } = config.http;
  if (corsOrigins.length > 0) app.enableCors({ origin: corsOrigins, credentials: true });
  await app.listen(port, '0.0.0.0');
}

await bootstrap();
