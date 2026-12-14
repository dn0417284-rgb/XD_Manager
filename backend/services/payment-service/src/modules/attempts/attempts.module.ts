import { Module } from "@nestjs/common";
import { AttemptsController } from "./attempts.controller";
import { AttemptsService } from "./attempts.service";
import { MomoModule } from "../../integrations/momo/momo.module";
@Module({
  imports: [MomoModule],
  controllers: [AttemptsController],
  providers: [AttemptsService],
  exports: [AttemptsService],
})
export class AttemptsModule {}
