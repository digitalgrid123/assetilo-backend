import { LoggerService } from '@nestjs/common';
import { Logger } from 'winston';

export class WinstonLoggerService implements LoggerService {
  constructor(private logger: Logger) {}

  log(message: string, context?: string): void {
    this.logger.info(message, { context });
  }

  error(message: string, trace?: unknown, context?: string): void {
    const traceString =
      trace instanceof Error ? trace.stack || trace.message : String(trace);
    this.logger.error(message, { trace: traceString, context });
  }

  warn(message: string, context?: string): void {
    this.logger.warn(message, { context });
  }

  debug(message: string, context?: string): void {
    this.logger.debug(message, { context });
  }

  verbose(message: string, context?: string): void {
    this.logger.verbose(message, { context });
  }
}
