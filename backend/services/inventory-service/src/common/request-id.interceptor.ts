import { randomUUID } from 'node:crypto';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface RequestWithId extends Request {
  requestId?: string;
}

/**
 * Gắn requestId cho mỗi yêu cầu và bổ sung vào envelope phản hồi thành công.
 */
@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithId>();
    const response = http.getResponse<Response>();

    const headerValue = request.headers['x-request-id'];
    const requestId =
      (Array.isArray(headerValue) ? headerValue[0] : headerValue) || randomUUID();
    request.requestId = requestId;
    response.setHeader('x-request-id', requestId);

    return next.handle().pipe(
      map((data) => {
        if (data && typeof data === 'object' && !Array.isArray(data) && !Buffer.isBuffer(data)) {
          const record = data as Record<string, unknown>;
          if (!('requestId' in record)) {
            return { ...record, requestId };
          }
        }
        return data;
      }),
    );
  }
}
