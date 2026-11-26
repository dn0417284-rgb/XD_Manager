import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AuditLogEntity } from '../modules/users/audit-log.entity';
import { RoleEntity } from '../modules/roles/role.entity';
import { SessionEntity } from '../modules/sessions/session.entity';
import { UserEntity } from '../modules/users/user.entity';
import { IdentityBaseline1764000000000 } from './migrations/1764000000000-IdentityBaseline';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required for identity migrations.');

export default new DataSource({
  type: 'mysql',
  url,
  entities: [UserEntity, RoleEntity, SessionEntity, AuditLogEntity],
  migrations: [IdentityBaseline1764000000000],
  synchronize: false,
  migrationsRun: false,
  migrationsTableName: 'typeorm_migrations',
});
