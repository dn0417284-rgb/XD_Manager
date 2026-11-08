import { Module } from '@nestjs/common';
import { GatewayController } from './routing/gateway.controller';

@Module({ controllers: [GatewayController] })
export class AppModule {}
