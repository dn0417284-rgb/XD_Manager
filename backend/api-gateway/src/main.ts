import { bootstrap } from "../../shared/bootstrap";
import { AppModule } from "./app.module";

import { gatewayCors } from "./cors";

void bootstrap(AppModule, "api-gateway", 3000, gatewayCors);
