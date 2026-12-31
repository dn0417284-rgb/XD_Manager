import type { Request } from 'express';

export interface CustomerAuthContext {
  userId: string;
  sessionId: string;
  roles: string[];
  displayName: string;
}

export type CustomerAuthenticatedRequest = Request & { auth?: CustomerAuthContext };
