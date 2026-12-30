import { bootstrap as startApp, type BootstrapOptions } from "../../shared/bootstrap";
import { AppModule } from "./app.module";

import { gatewayCors } from "./cors";

export function bootstrap(options?: BootstrapOptions) {
  return startApp(AppModule, "api-gateway", 3000, options, gatewayCors);
}

if (require.main === module) void bootstrap();
