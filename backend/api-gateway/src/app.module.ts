import { HealthModule } from '../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { GatewayController } from './routing/gateway.controller';
import { ChatSocketGateway } from './routing/chat-socket.gateway';

@Module({ imports: [HealthModule], controllers: [GatewayController], providers: [ChatSocketGateway] })
export class AppModule {}
