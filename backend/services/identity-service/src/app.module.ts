import { HealthModule } from "../../../shared/health/health.module";
import { Module } from "@nestjs/common";
import { IdentityDatabaseModule } from "./database/identity-database.module";
import { RolesModule } from "./modules/roles/roles.module";
import { UsersModule } from "./modules/users/users.module";

@Module({
  imports: [IdentityDatabaseModule, HealthModule, RolesModule, UsersModule],
})
export class AppModule {}
