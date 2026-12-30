import { bootstrap as startApp, type BootstrapOptions } from "../../../shared/bootstrap";
import { AppModule } from "./app.module";

export function bootstrap(options?: BootstrapOptions) {
  return startApp(AppModule, "chatbot-service", 3011, options);
}

if (require.main === module) void bootstrap();
