import { Body, Controller, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { resolveChatActor } from "../../auth/chatbot-actor";
import type { ChatMessageInput } from "./chatbot.types";
import { ChatbotService } from "./chatbot.service";

@Controller("v1/chatbot")
export class ChatbotController {
  constructor(private readonly chatbot: ChatbotService) {}

  // Trợ lý AI: nhận câu hỏi, phân quyền theo vai trò người hỏi (hỗ trợ cả khách vãng lai).
  @Post("message")
  async message(@Req() request: Request, @Body() body: ChatMessageInput) {
    const actor = resolveChatActor(request);
    return { data: await this.chatbot.reply(actor, body) };
  }

  // Bí danh cho tiện tích hợp phía client.
  @Post("ask")
  async ask(@Req() request: Request, @Body() body: ChatMessageInput) {
    const actor = resolveChatActor(request);
    return { data: await this.chatbot.reply(actor, body) };
  }
}
