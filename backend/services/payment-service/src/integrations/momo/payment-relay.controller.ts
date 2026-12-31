import {
  Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Logger,
  Header, HttpCode, Injectable, Post, UnauthorizedException, UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { verifyGatewayIdentity } from "../../../../../shared/gateway-assertion";
import { PaymentRelayService, type RelaySettings } from "./payment-relay.service";

@Injectable()
export class RelayAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const assertion = request.headers["x-gateway-assertion"];
    const identity = typeof assertion === "string" && verifyGatewayIdentity(assertion);
    if (!identity) throw new UnauthorizedException();
    if (!identity.roles.includes("ADMIN")) throw new ForbiddenException();
    return true;
  }
}

@Controller("v1/admin/payment-relay")
export class PaymentRelayController {
  private readonly logger = new Logger(PaymentRelayController.name);
  constructor(private readonly relay: PaymentRelayService) {}

  @Post("register")
  @HttpCode(200)
  register(@Body() input: { proxyUrl: string; timestamp: number; signature: string }) {
    return this.relay.register(input);
  }

  @Get()
  @UseGuards(RelayAdminGuard)
  @Header("Cache-Control", "no-store")
  read() {
    return this.relay.status().catch(error => {
      this.logger.error("Failed to read MoMo relay status; returning environment defaults.", error instanceof Error ? error.stack : undefined);
      return this.relay.safeStatus();
    });
  }

  @Post()
  @UseGuards(RelayAdminGuard)
  @HttpCode(200)
  update(@Body() input: Partial<RelaySettings>) {
    return this.relay.update(input);
  }
}
