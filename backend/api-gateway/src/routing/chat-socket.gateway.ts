import { BadGatewayException, Injectable } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { serviceFetch, serviceOrigin } from '../../../shared/service-http';
import { signGatewayIdentity } from '../../../shared/gateway-assertion';

interface SocketIdentity {
  userId: string;
  sessionId: string;
  roles: string[];
  displayName: string;
  mustChangePassword: boolean;
}

@WebSocketGateway({ namespace: '/chat' })
@Injectable()
export class ChatSocketGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() private namespace!: Namespace;

  afterInit(namespace: Namespace) {
    namespace.use((socket, next) => {
      void this.authenticate(socket).then((identity) => {
        socket.data.identity = identity;
        socket.data.accessToken = this.accessToken(socket);
        next();
      }).catch(() => next(new Error('UNAUTHORIZED')));
    });
  }

  async handleConnection(socket: Socket) {
    const identity = socket.data.identity as SocketIdentity | undefined;
    if (!identity) { socket.disconnect(true); return; }
    try {
      await socket.join(this.userRoom(identity.userId));
      if (identity.roles.includes('CUSTOMER')) {
        const assertion = signGatewayIdentity(identity);
        const response = await serviceFetch(new URL('/v1/chat/conversations/me', serviceOrigin('customer', 3008)), {
          method: 'GET', headers: { 'x-gateway-assertion': assertion },
        });
        if (!response.ok) throw new Error('Customer conversation unavailable');
        const result = await response.json() as { data?: { id?: unknown } };
        if (typeof result.data?.id !== 'string') throw new Error('Invalid customer conversation');
        await socket.join(this.conversationRoom(result.data.id));
      }
      if (identity.roles.includes('OWNER')) await socket.join('owner-inbox');

      // A socket is revalidated against Identity periodically so logout, lock, or revocation closes subscriptions.
      const timer = setInterval(() => {
        void this.authenticateToken(socket.data.accessToken as string)
          .then((current) => {
            if (current.userId !== identity.userId || current.sessionId !== identity.sessionId || current.roles.join(',') !== identity.roles.join(',') || current.mustChangePassword) socket.disconnect(true);
          })
          .catch(() => socket.disconnect(true));
      }, 30_000);
      socket.data.identityCheckTimer = timer;
    } catch {
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: Socket) {
    const timer = socket.data.identityCheckTimer as ReturnType<typeof setInterval> | undefined;
    if (timer) clearInterval(timer);
  }

  publishMessage(conversationId: string, message: unknown) {
    const event = { conversationId, message };
    this.namespace.to(this.conversationRoom(conversationId)).emit('message.created', event);
    this.namespace.to('owner-inbox').emit('message.created', event);
  }

  publishConversation(conversationId: string, conversation: unknown) {
    const event = { conversationId, conversation };
    this.namespace.to(this.conversationRoom(conversationId)).emit('conversation.updated', event);
    this.namespace.to('owner-inbox').emit('conversation.updated', event);
  }

  publishRead(userId: string, read: unknown) {
    this.namespace.to(this.userRoom(userId)).emit('read.updated', read);
  }

  private conversationRoom(id: string) { return `conversation:${id}`; }
  private userRoom(id: string) { return `user:${id}`; }

  private accessToken(socket: Socket): string {
    const token = socket.handshake.auth?.accessToken;
    if (typeof token !== 'string' || token.length < 20 || token.length > 4096) throw new Error('Missing access token');
    return token;
  }

  private async authenticate(socket: Socket): Promise<SocketIdentity> {
    return this.authenticateToken(this.accessToken(socket));
  }

  private async authenticateToken(token: string): Promise<SocketIdentity> {
    const result = await serviceFetch(new URL('/internal/v1/auth/introspect', serviceOrigin('identity', 3001)), {
      method: 'GET', headers: { authorization: `Bearer ${token}` },
    });
    if (result.status === 401 || result.status === 403) throw new Error('Invalid session');
    if (!result.ok) throw new BadGatewayException('Identity introspection failed');
    const identity = await result.json() as Partial<SocketIdentity>;
    if (typeof identity.userId !== 'string' || typeof identity.sessionId !== 'string' || typeof identity.displayName !== 'string' ||
        !Array.isArray(identity.roles) || identity.roles.some((role) => typeof role !== 'string') ||
        typeof identity.mustChangePassword !== 'boolean' || identity.mustChangePassword ||
        !(identity.roles.includes('CUSTOMER') || identity.roles.includes('OWNER'))) {
      throw new Error('Role is not allowed to use chat sockets');
    }
    return identity as SocketIdentity;
  }
}
