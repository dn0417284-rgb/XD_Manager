import { mysqlOptions } from '../../../../shared/mysql';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogEntity } from '../modules/users/audit-log.entity';
import { OtpCodeEntity } from '../modules/otp/otp-code.entity';
import { RoleEntity } from '../modules/roles/role.entity';
import { SessionEntity } from '../modules/sessions/session.entity';
import { UserEntity } from '../modules/users/user.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'mysql',
      ...mysqlOptions(process.env.DATABASE_URL),
      entities: [UserEntity, RoleEntity, SessionEntity, AuditLogEntity, OtpCodeEntity],
      synchronize: false,
      migrationsRun: false,
      migrationsTableName: 'typeorm_migrations',
      retryAttempts: 1,
    }),
  ],
})
export class IdentityDatabaseModule {}
