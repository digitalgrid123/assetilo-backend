import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import cookieParser from 'cookie-parser';
import { CACHE_TTL } from './shared/constants/app.constant';
import type { Server } from 'http';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: [
      'https://assetilo.com',
      'https://www.assetilo.com',
      'https://api.assetilo.com',
      process.env.NODE_ENV === 'development'
        ? 'http://localhost:3000'
        : undefined,
    ].filter(Boolean),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'X-Requested-With',
      'X-CSRF-Token',
      'X-Organization-Slug',
    ],
    exposedHeaders: ['Set-Cookie', 'Authorization'],
    maxAge: CACHE_TTL.LONG,
  });

  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');

  const port = parseInt(process.env.PORT || '3000', 10);
  const server = (await app.listen(port)) as Server;
  console.log(`Application is running on: http://localhost:${port}`);

  const gracefulShutdown = async (signal: string): Promise<void> => {
    console.log(`\n${signal} received - shutting down gracefully...`);
    try {
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });

      // Close all module-level cleanup (OnModuleDestroy hooks)
      await app.close();
      console.log('✅ Application shut down gracefully');
      process.exit(0);
    } catch (error) {
      console.error('❌ Error during graceful shutdown:', error);
      process.exit(1);
    } finally {
      // Force shutdown after 15 seconds
      setTimeout(() => {
        console.error('❌ Forced shutdown after 15s timeout');
        process.exit(1);
      }, 15000);
    }
  };

  process.on('SIGTERM', () => {
    gracefulShutdown('SIGTERM').catch((err) => {
      console.error('Error in SIGTERM handler:', err);
    });
  });
  process.on('SIGINT', () => {
    gracefulShutdown('SIGINT').catch((err) => {
      console.error('Error in SIGINT handler:', err);
    });
  });
}
bootstrap().catch((err) => {
  console.error('Failed to bootstrap application:', err);
  process.exit(1);
});
