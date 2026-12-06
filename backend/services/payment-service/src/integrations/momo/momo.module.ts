import { Module } from '@nestjs/common';
import { MomoAdapter } from './momo.adapter';

@Module({ providers: [MomoAdapter], exports: [MomoAdapter] })
export class MomoModule {}
