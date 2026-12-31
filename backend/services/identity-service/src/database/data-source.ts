import { mysqlOptions } from '../../../../shared/mysql';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AuditLogEntity } from '../modules/users/audit-log.entity';
import { OtpCodeEntity } from '../modules/otp/otp-code.entity';
import { RoleEntity } from '../modules/roles/role.entity';
import { SessionEntity } from '../modules/sessions/session.entity';
import { UserEntity } from '../modules/users/user.entity';
import { IdentityBaseline1764000000000 } from './migrations/1764000000000-IdentityBaseline';
import { OtpCodes1771000000000 } from './migrations/1771000000000-OtpCodes';

import { HasPassword1798000000000 } from './migrations/1798000000000-HasPassword';
import { UserAvatar1799000000000 } from './migrations/1799000000000-UserAvatar';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required for identity migrations.');

export default new DataSource({
  type: 'mysql',
  ...mysqlOptions(url),
  entities: [UserEntity, RoleEntity, SessionEntity, AuditLogEntity, OtpCodeEntity],
  migrations: [IdentityBaseline1764000000000, OtpCodes1771000000000, HasPassword1798000000000, UserAvatar1799000000000],
  synchronize: false,
  migrationsRun: false,
  migrationsTableName: 'typeorm_migrations',
});
