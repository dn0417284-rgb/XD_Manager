import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type { CustomerAuthenticatedRequest } from "./customer-auth.types";

@Injectable()
export class CustomerRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<CustomerAuthenticatedRequest>();
    if (request.auth?.roles.includes("CUSTOMER")) return true;
    throw new ForbiddenException(
      "Chức năng này chỉ dành cho tài khoản CUSTOMER.",
    );
  }
}
