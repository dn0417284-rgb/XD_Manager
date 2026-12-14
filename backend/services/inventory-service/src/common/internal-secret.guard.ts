import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { INTERNAL_SECRET_HEADER } from "../../../../shared/internal-auth";

@Injectable()
export class InternalSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = process.env.INTERNAL_SHARED_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32)
      throw new ServiceUnavailableException(
        "INTERNAL_SHARED_SECRET chưa được cấu hình hợp lệ.",
      );
    const request = context.switchToHttp().getRequest<Request>();
    const raw = request.headers[INTERNAL_SECRET_HEADER];
    const provided = Array.isArray(raw) ? raw[0] : raw;
    const expectedBytes = Buffer.from(secret);
    const providedBytes = Buffer.from(provided ?? "");
    if (
      providedBytes.length !== expectedBytes.length ||
      !timingSafeEqual(providedBytes, expectedBytes)
    )
      throw new UnauthorizedException("Yêu cầu nội bộ không hợp lệ.");
    return true;
  }
}
