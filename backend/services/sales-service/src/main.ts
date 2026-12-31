import { bootstrap as startApp, type BootstrapOptions } from '../../../shared/bootstrap';
import { AppModule } from './app.module';

export function bootstrap(options?: BootstrapOptions) {
  return startApp(AppModule, 'sales-service', 3004, options);
}

if (require.main === module) void bootstrap();
