import { bootstrap as startApp, type BootstrapOptions } from '../../../shared/bootstrap';
import { AppModule } from './app.module';

export function bootstrap(options?: BootstrapOptions) {
  return startApp(AppModule, 'catalog-service', 3002, options);
}

if (require.main === module) void bootstrap();
