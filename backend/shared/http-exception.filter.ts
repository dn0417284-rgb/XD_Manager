import {
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";

// Only use with fixed, client-safe messages, never upstream error text.
export class PublicServiceUnavailableException extends ServiceUnavailableException {}

function errorCode(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return "VALIDATION_ERROR";
    case HttpStatus.UNAUTHORIZED:
      return "UNAUTHENTICATED";
    case HttpStatus.FORBIDDEN:
      return "FORBIDDEN";
    case HttpStatus.NOT_FOUND:
      return "NOT_FOUND";
    case HttpStatus.CONFLICT:
      return "CONFLICT";
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return "BUSINESS_RULE_FAILED";
    case HttpStatus.TOO_MANY_REQUESTS:
      return "RATE_LIMITED";
    case HttpStatus.BAD_GATEWAY:
      return "UPSTREAM_UNAVAILABLE";
    case HttpStatus.SERVICE_UNAVAILABLE:
      return "SERVICE_UNAVAILABLE";
    default:
      return "INTERNAL_ERROR";
  }
}

@Catch()
export class HttpExceptionEnvelopeFilter implements ExceptionFilter {
  catch(
    exception: unknown,
    host: Parameters<ExceptionFilter["catch"]>[1],
  ): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const requestId =
      typeof request.headers["x-request-id"] === "string" &&
      /^[\w.-]{1,80}$/.test(request.headers["x-request-id"])
        ? request.headers["x-request-id"]
        : randomUUID();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload =
      exception instanceof HttpException ? exception.getResponse() : null;
    const rawMessage =
      typeof payload === "string"
        ? payload
        : payload && typeof payload === "object" && "message" in payload
          ? (payload as { message?: unknown }).message
          : null;
    const message =
      status >= 500 && !(exception instanceof PublicServiceUnavailableException)
        ? "Đã xảy ra lỗi hệ thống."
        : Array.isArray(rawMessage)
          ? rawMessage.join("; ")
          : typeof rawMessage === "string"
            ? rawMessage
            : "Yêu cầu không thể xử lý.";

    response.setHeader("X-Request-ID", requestId);
    response.status(status).json({
      error: {
        code: errorCode(status),
        message,
        retryable: status === 502 || status === 503 || status === 504,
      },
      requestId,
    });
  }
}
