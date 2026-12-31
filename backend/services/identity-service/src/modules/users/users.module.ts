import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { OtpModule } from "../otp/otp.module";
import { RoleEntity } from "../roles/role.entity";
import { SessionEntity } from "../sessions/session.entity";
import { AuditLogEntity } from "./audit-log.entity";
import { AccountsController } from "./accounts.controller";
import { AccountsService } from "./accounts.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { InternalAuthController } from "./internal-auth.controller";
import { RolesGuard } from "./roles.guard";
import { SessionGuard } from "./session.guard";
import { UserEntity } from "./user.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      RoleEntity,
      SessionEntity,
      AuditLogEntity,
    ]),
    OtpModule,
  ],
  controllers: [AuthController, AccountsController, InternalAuthController],
  providers: [AuthService, AccountsService, SessionGuard, RolesGuard],
})
export class UsersModule {}
