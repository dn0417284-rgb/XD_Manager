import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

export interface ActorContext {
  readonly id: string | null;
  readonly role: string | null;
  readonly roles?: readonly string[];
}

export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ActorContext => {
    const request = context
      .switchToHttp()
      .getRequest<Request & { inventoryActor?: ActorContext }>();
    return request.inventoryActor ?? { id: null, role: null, roles: [] };
  },
);
