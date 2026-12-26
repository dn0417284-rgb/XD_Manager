import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { OtpCodeEntity } from "./otp-code.entity";
import { OtpController } from "./otp.controller";
import { OtpService } from "./otp.service";

@Module({
  imports: [TypeOrmModule.forFeature([OtpCodeEntity])],
  controllers: [OtpController],
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
