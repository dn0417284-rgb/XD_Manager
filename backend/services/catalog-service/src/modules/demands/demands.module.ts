import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CatalogAccessGuard } from "../../auth/catalog-access.guard";
import { DemandsController } from "./demands.controller";
import { DemandsService } from "./demands.service";
import { ProductDemandEntity } from "./product-demand.entity";

@Module({
  imports: [TypeOrmModule.forFeature([ProductDemandEntity])],
  controllers: [DemandsController],
  providers: [DemandsService, CatalogAccessGuard],
  exports: [DemandsService],
})
export class DemandsModule {}
