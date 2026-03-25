import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const errorResponse = isHttpException ? exception.getResponse() : undefined;

    const message =
      typeof errorResponse === 'string'
        ? errorResponse
        : ((errorResponse as { message?: string | string[] })?.message ??
          (exception as { message?: string }).message ??
          'Unexpected error');

    const messagesArray = Array.isArray(message) ? message : [message];

    this.logger.error(
      `[${request.method}] ${request.url} → ${status} :: ${messagesArray.join(
        ' | ',
      )}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    response.status(status).json({
      statusCode: status,
      path: request.url,
      timestamp: new Date().toISOString(),
      message: messagesArray,
    });
  }
}
