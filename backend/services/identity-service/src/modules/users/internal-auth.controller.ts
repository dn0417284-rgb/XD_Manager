import {
  Controller,
  Get,
  Headers,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { SessionGuard } from "./session.guard";
import type { AuthenticatedRequest } from "./auth.types";

@Controller("internal/v1/auth")
export class InternalAuthController {
  @Get("introspect")
  @UseGuards(SessionGuard)
  introspect(
    @Req() request: AuthenticatedRequest,
    @Headers("authorization") authorization?: string,
  ) {
    if (!authorization?.startsWith("Bearer ") || !request.auth)
      throw new UnauthorizedException();
    return {
      userId: request.auth.userId,
      roles: request.auth.roles,
      sessionId: request.auth.sessionId,
      displayName: request.auth.displayName,
      mustChangePassword: request.auth.mustChangePassword,
    };
  }
}
