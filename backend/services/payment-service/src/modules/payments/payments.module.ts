import { Module } from "@nestjs/common";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { PaymentDatabaseModule } from "../../database/database.module";
import { AttemptsModule } from "../attempts/attempts.module";

@Module({
  imports: [PaymentDatabaseModule, AttemptsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
