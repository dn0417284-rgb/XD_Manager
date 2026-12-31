import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { CustomerAuthGuard } from "../../auth/customer-auth.guard";
import type { CustomerAuthenticatedRequest } from "../../auth/customer-auth.types";
import { ConversationsService } from "./conversations.service";
import type { IncomingChatFile } from "./private-chat-media";

@Controller("v1/chat")
@UseGuards(CustomerAuthGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get("conversations/me")
  mine(@Req() request: CustomerAuthenticatedRequest) {
    return this.conversations.customerConversation(request.auth!);
  }

  @Get("conversations")
  inbox(
    @Req() request: CustomerAuthenticatedRequest,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.conversations.ownerInbox(request.auth!, page, pageSize);
  }

  @Get("conversations/:id/messages")
  history(
    @Req() request: CustomerAuthenticatedRequest,
    @Param("id") id: string,
    @Query("afterSequence") after?: string,
    @Query("beforeSequence") before?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.conversations.history(
      request.auth!,
      id,
      after,
      before,
      pageSize,
    );
  }

  @Post("conversations/:id/messages")
  @UseInterceptors(
    FilesInterceptor("images", 5, {
      limits: { files: 5, fileSize: 5 * 1024 * 1024 },
    }),
  )
  send(
    @Req() request: CustomerAuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: unknown,
    @UploadedFiles() files: IncomingChatFile[],
  ) {
    if (files?.length)
      return this.conversations.sendWithImages(request.auth!, id, body, files);
    return this.conversations.send(request.auth!, id, body);
  }

  @Get("attachments/:id")
  async attachment(
    @Req() request: CustomerAuthenticatedRequest,
    @Param("id") id: string,
    @Res() response: Response,
  ) {
    const file = await this.conversations.attachmentFor(request.auth!, id);
    response.setHeader("Content-Type", file.mime);
    response.setHeader("Content-Length", file.size);
    response.setHeader("Content-Disposition", "inline");
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    file.stream.pipe(response);
  }

  @Post("conversations/:id/read")
  read(
    @Req() request: CustomerAuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: { sequence?: unknown },
  ) {
    return this.conversations.markRead(request.auth!, id, body?.sequence);
  }

  @Patch("conversations/:id/status")
  setStatus(
    @Req() request: CustomerAuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: { status?: unknown },
  ) {
    return this.conversations.setStatus(request.auth!, id, body?.status);
  }
}
