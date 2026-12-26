import { Module } from "@nestjs/common";
import { HealthModule } from "../../../shared/health/health.module";
import { ChatbotModule } from "./modules/chatbot/chatbot.module";

@Module({
  imports: [HealthModule, ChatbotModule],
})
export class AppModule {}
