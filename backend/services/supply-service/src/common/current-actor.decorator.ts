import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';




export interface ActorContext {
  readonly id: string | null;
  readonly role: string | null;
}

export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ActorContext => {
    const request = context.switchToHttp().getRequest<Request & { supplyActor?: ActorContext }>();
    return request.supplyActor ?? { id: null, role: null };
  },
);
