import type { Request } from 'express';

export interface AccessClaims {
  sub: string;
  sid: string;
  ver: number;
  hasPassword: boolean;
  iat: number;
  exp: number;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  authVersion: number;
  roles: string[];
  displayName: string;
  mustChangePassword: boolean;
}

export type AuthenticatedRequest = Request & { auth?: AuthContext };
