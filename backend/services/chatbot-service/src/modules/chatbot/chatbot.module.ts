import { Module } from "@nestjs/common";
import { ChatbotController } from "./chatbot.controller";
import { ChatbotService } from "./chatbot.service";
import { LlmClient } from "./llm.client";
import { ChatbotTools } from "./tools.service";

@Module({
  controllers: [ChatbotController],
  providers: [ChatbotService, ChatbotTools, LlmClient],
})
export class ChatbotModule {}
