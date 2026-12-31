import { Controller, Get, Module } from "@nestjs/common";

@Controller("health")
class HealthController {
  private readonly service = process.env.SERVICE_NAME ?? "backend";

  @Get()
  health() {
    return { service: this.service, status: "ok" };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
