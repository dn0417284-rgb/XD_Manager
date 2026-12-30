import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { mysqlOptions } from '../../../../shared/mysql';
import { ReportingBaseline1799000000000 } from './migrations/1799000000000-ReportingBaseline';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for reporting migrations.');

export default new DataSource({
  type: 'mysql',
  ...mysqlOptions(process.env.DATABASE_URL),
  synchronize: false,
  migrationsTableName: 'typeorm_migrations',
  migrations: [ReportingBaseline1799000000000],
});
