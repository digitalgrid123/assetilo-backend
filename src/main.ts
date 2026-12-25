import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { CACHE_TTL } from './shared/constants/app.constant';
import compression from 'compression';
import helmet from 'helmet';
import type { Server } from 'http';
import { DataSource } from 'typeorm';
import { AllExceptionsFilter } from './shared/filters/http-exception.filter';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { WinstonLoggerService } from './shared/logger/winston.logger';
import type { Logger } from 'winston';
import { setupSwagger, isSwaggerEnabled, SWAGGER_PATH } from './swagger';

let logger: WinstonLoggerService;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  const winstonLogger = app.get<Logger>(WINSTON_MODULE_PROVIDER);
  logger = new WinstonLoggerService(winstonLogger);
  app.useLogger(logger);

  try {
    const dataSource = app.get(DataSource);
    await dataSource.query('SELECT 1');
    logger.log('Database connection verified successfully');
  } catch (error) {
    logger.error(
      `❌ CRITICAL: Database connection failed. Cannot start application. Error: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    process.exit(1);
  }

  // Enable CORS in production for Google Auth and other cross-origin flows
  const isProduction = process.env.NODE_ENV === 'production';
  const allowedOrigins = new Set<string>([
    'https://assetilo.com',
    'https://www.assetilo.com',
    'https://app.assetilo.com',
    ...(!isProduction ? ['http://localhost:3000'] : []),
    // Extra origins, comma-separated (e.g. a free *.vercel.app frontend address)
    ...(process.env.CORS_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  ]);

  app.enableCors({
    origin: Array.from(allowedOrigins),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'X-Requested-With',
      'X-CSRF-Token',
      'x-csrf-token',
      'X-Organization-Slug',
      'x-organization-slug',
      'Origin',
    ],
    exposedHeaders: ['Set-Cookie', 'Authorization'],
    maxAge: CACHE_TTL.LONG,
  });

  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: 'unsafe-none' },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://fonts.googleapis.com',
          ],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://accounts.google.com',
            'https://www.googletagmanager.com',
            'https://www.google-analytics.com',
            'https://*.google-analytics.com',
            'https://*.googletagmanager.com',
            'https://www.google.com',
            'https://www.gstatic.com',
          ],
          imgSrc: [
            "'self'",
            'data:',
            'https://*.googleusercontent.com',
            'https://*.google-analytics.com',
            'https://*.googletagmanager.com',
            'https://www.google-analytics.com',
            'https://www.google.com',
            'https://www.gstatic.com',
          ],
          connectSrc: [
            "'self'",
            'https://api.assetilo.com',
            'https://assetilo.com',
            'https://accounts.google.com',
            'https://*.google-analytics.com',
            'https://*.analytics.google.com',
            'https://*.googletagmanager.com',
            'https://region1.google-analytics.com',
            'https://www.google-analytics.com',
            'https://www.google.com',
            ...(!isProduction ? ['http://localhost:3000'] : []),
          ],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          frameSrc: [
            "'self'",
            'https://accounts.google.com',
            'https://www.google.com',
          ],
          mediaSrc: ["'self'"],
          objectSrc: ["'none'"],
        },
      },
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      xssFilter: true,
      noSniff: true,
      hidePoweredBy: true,
      frameguard: { action: 'deny' },
    }),
  );

  app.use(
    compression({
      filter: (req, res) => {
        if (req.headers['x-no-compression']) return false;
        return compression.filter(req, res);
      },
      level: 6,
    }),
  );

  // Behind proxies (Render's load balancer, a Vercel /api rewrite, ...) set
  // TRUST_PROXY to the number of proxy hops so req.ip (used by rate limiting)
  // is the visitor's real IP instead of the proxy's.
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy) {
    const hops = Number(trustProxy);
    (
      app.getHttpAdapter().getInstance() as {
        set: (key: string, value: unknown) => void;
      }
    ).set('trust proxy', Number.isNaN(hops) ? trustProxy === 'true' : hops);
  }

  app.use(cookieParser());
  app.use(json({ limit: '10mb', strict: true }));
  app.use(urlencoded({ extended: true, limit: '10mb', parameterLimit: 1000 }));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      disableErrorMessages: process.env.NODE_ENV === 'production',
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  app.setGlobalPrefix('api');

  setupSwagger(app);

  const port = parseInt(process.env.PORT || '3000', 10);
  const server = (await app.listen(port)) as Server;

  server.setTimeout(120000);
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  logger.log(`Application is running on: http://localhost:${port}`);
  logger.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
  if (isSwaggerEnabled()) {
    logger.log(`📚 Swagger docs: http://localhost:${port}/${SWAGGER_PATH}`);
  }
  logger.log(`🔒 Security: Helmet enabled, Compression enabled`);

  const gracefulShutdown = async (signal: string): Promise<void> => {
    logger.log(`${signal} received — initiating graceful shutdown...`);

    const shutdownTimeout = setTimeout(() => {
      logger.error('❌ Forced shutdown after 15s timeout');
      process.exit(1);
    }, 15000);

    try {
      await new Promise<void>((resolve) => {
        server.close(() => {
          logger.log('HTTP server closed');
          clearTimeout(shutdownTimeout);
          resolve();
        });
      });

      await app.close();
      logger.log('Application shut down gracefully');
      setTimeout(() => process.exit(0), 100);
    } catch (error) {
      logger.error('❌ Error during graceful shutdown:', error);
      clearTimeout(shutdownTimeout);
      setTimeout(() => process.exit(1), 100);
    }
  };

  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => void gracefulShutdown('SIGINT'));

  process.on('uncaughtException', (error) => {
    logger.error('❌ Uncaught Exception:', error);
    void gracefulShutdown('UNCAUGHT_EXCEPTION');
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('❌ Unhandled Promise Rejection:', reason);
    void gracefulShutdown('UNHANDLED_REJECTION');
  });
}

bootstrap().catch((err) => {
  logger.error('❌ Failed to bootstrap application:', err);
  setTimeout(() => process.exit(1), 100);
});
