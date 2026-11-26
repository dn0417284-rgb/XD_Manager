import { randomUUID } from 'node:crypto';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ErrorCodes, type BusinessErrorPayload } from './api-error';
import type { RequestWithId } from './request-id.interceptor';

interface HttpErrorResponseShape {
  code?: string;
  message?: string | string[];
  fields?: Record<string, string>;
  retryable?: boolean;
  error?: string;
  statusCode?: number;
}

/**
 * Chuẩn hóa mọi lỗi về envelope { error: { code, message, fields?, retryable }, requestId }.
 * Không lộ stack/SQL/secret ra phản hồi.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();
    const requestId = request.requestId ?? randomUUID();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: BusinessErrorPayload = {
      code: ErrorCodes.INTERNAL_ERROR,
      message: 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau.',
      retryable: false,
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const raw = exception.getResponse();
      body = this.normalize(raw, status, exception.message);
    } else {
      this.logger.error(
        `Lỗi không mong đợi: ${exception instanceof Error ? exception.message : String(exception)}`,
      );
    }

    response.status(status).type('application/json').json({ error: body, requestId });
  }

  private normalize(
    raw: string | object,
    status: number,
    fallbackMessage: string,
  ): BusinessErrorPayload {
    if (typeof raw === 'string') {
      return this.fromStatus(status, raw);
    }

    const shape = raw as HttpErrorResponseShape;
    if (typeof shape.code === 'string') {
      return {
        code: shape.code,
        message: typeof shape.message === 'string' ? shape.message : fallbackMessage,
        ...(shape.fields ? { fields: shape.fields } : {}),
        retryable: shape.retryable === true,
      };
    }

    // Lỗi từ ValidationPipe: { message: string[], error, statusCode }
    if (Array.isArray(shape.message)) {
      return {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Dữ liệu gửi lên không hợp lệ.',
        fields: this.toFieldMap(shape.message),
        retryable: false,
      };
    }

    if (typeof shape.message === 'string') {
      return this.fromStatus(status, shape.message);
    }

    return this.fromStatus(status, fallbackMessage);
  }

  private toFieldMap(messages: string[]): Record<string, string> {
    const fields: Record<string, string> = {};
    for (const message of messages) {
      const [maybeField] = message.split(' ');
      const key = maybeField && maybeField.length > 0 ? maybeField : 'request';
      fields[key] = message;
    }
    return fields;
  }

  private fromStatus(status: number, message: string): BusinessErrorPayload {
    const code =
      status === HttpStatus.BAD_REQUEST
        ? ErrorCodes.VALIDATION_ERROR
        : status === HttpStatus.NOT_FOUND
          ? ErrorCodes.NOT_FOUND
          : status === HttpStatus.FORBIDDEN
            ? ErrorCodes.FORBIDDEN
            : status === HttpStatus.UNAUTHORIZED
              ? ErrorCodes.UNAUTHENTICATED
              : status >= HttpStatus.INTERNAL_SERVER_ERROR
                ? ErrorCodes.INTERNAL_ERROR
                : ErrorCodes.VALIDATION_ERROR;
    return {
      code,
      message,
      retryable: status === HttpStatus.BAD_GATEWAY || status === HttpStatus.SERVICE_UNAVAILABLE,
    };
  }
}
