import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { SupplyGatewayGuard } from '../../common/gateway-auth.guard';
import { SuppliersController, SuppliersLegacyController } from './suppliers.controller';
import { SupplierEntity, SupplierProductEntity } from './suppliers.entity';
import { SuppliersService } from './suppliers.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([SupplierEntity, SupplierProductEntity]),
    InfrastructureModule,
  ],
  controllers: [SuppliersController, SuppliersLegacyController],
  providers: [SuppliersService, SupplyGatewayGuard],
  exports: [SuppliersService],
})
export class SuppliersModule {}
