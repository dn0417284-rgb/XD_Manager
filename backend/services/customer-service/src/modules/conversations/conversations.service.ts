import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomUUID } from "node:crypto";
import { DataSource, In, Repository } from "typeorm";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import {
  InternalServerErrorException,
  PayloadTooLargeException,
} from "@nestjs/common";
import type { CustomerAuthContext } from "../../auth/customer-auth.types";
import { CustomerEntity } from "../profiles/customer.entity";
import { ProfilesService } from "../profiles/profiles.service";
import {
  ConversationEntity,
  ConversationReadEntity,
  MessageAttachmentEntity,
  MessageEntity,
} from "./conversation.entity";
import {
  chatImagePath,
  deleteChatImage,
  storeChatImage,
  type IncomingChatFile,
} from "./private-chat-media";

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly conversations: Repository<ConversationEntity>,
    @InjectRepository(MessageEntity)
    private readonly messages: Repository<MessageEntity>,
    @InjectRepository(ConversationReadEntity)
    private readonly reads: Repository<ConversationReadEntity>,
    @InjectRepository(MessageAttachmentEntity)
    private readonly attachments: Repository<MessageAttachmentEntity>,
    @InjectRepository(CustomerEntity)
    private readonly customers: Repository<CustomerEntity>,
    private readonly dataSource: DataSource,
    private readonly profiles: ProfilesService,
  ) {}

  async customerConversation(auth: CustomerAuthContext) {
    if (!auth.roles.includes("CUSTOMER"))
      throw new ForbiddenException(
        "Chỉ CUSTOMER được truy cập hội thoại của khách.",
      );
    const profile = await this.profiles.getOrCreate(auth);
    let conversation = await this.conversations.findOne({
      where: { customerId: profile.id },
    });
    if (!conversation) {
      try {
        conversation = await this.conversations.save(
          this.conversations.create({
            id: randomUUID(),
            customerId: profile.id,
            status: "OPEN",
            lastSequence: 0,
          }),
        );
      } catch {
        conversation = await this.conversations.findOne({
          where: { customerId: profile.id },
        });
        if (!conversation)
          throw new ConflictException("Không thể tạo hội thoại lúc này.");
      }
    }
    return {
      data: {
        ...this.conversationDto(conversation),
        unreadCount: await this.unreadCount(auth.userId, [
          conversation.id,
        ]).then((counts) => counts.get(conversation!.id) ?? 0),
      },
    };
  }

  async ownerInbox(auth: CustomerAuthContext, page = "1", pageSize = "20") {
    this.requireOwner(auth);
    const p = this.page(page, 1_000_000);
    const size = this.page(pageSize, 100);
    const [rows, total] = await this.conversations.findAndCount({
      order: { lastMessageAt: "DESC", createdAt: "DESC" },
      skip: (p - 1) * size,
      take: size,
    });
    const unread = await this.unreadCount(
      auth.userId,
      rows.map((row) => row.id),
    );
    const customers = rows.length
      ? await this.customers.find({
          where: { id: In(rows.map((row) => row.customerId)) },
          select: { id: true, name: true },
        })
      : [];
    const customerNames = new Map(
      customers.map((customer) => [customer.id, customer.name]),
    );
    return {
      data: rows.map((row) => ({
        ...this.conversationDto(row),
        customerName: customerNames.get(row.customerId) ?? "",
        unreadCount: unread.get(row.id) ?? 0,
      })),
      meta: { page: p, pageSize: size, total },
    };
  }

  async history(
    auth: CustomerAuthContext,
    conversationId: string,
    afterValue?: string,
    beforeValue?: string,
    pageSizeValue?: string,
  ) {
    const conversation = await this.accessConversation(auth, conversationId);
    if (afterValue !== undefined && beforeValue !== undefined)
      throw new BadRequestException(
        "Chỉ truyền một cursor: afterSequence hoặc beforeSequence.",
      );
    const pageSize =
      pageSizeValue === undefined ? 50 : this.page(pageSizeValue, 100);
    if (beforeValue !== undefined) {
      const before = this.page(beforeValue, Number.MAX_SAFE_INTEGER, true);
      const rows = await this.messages
        .createQueryBuilder("m")
        .where("m.conversationId = :id AND m.sequence < :before", {
          id: conversation.id,
          before,
        })
        .orderBy("m.sequence", "DESC")
        .take(pageSize)
        .getMany();
      rows.reverse();
      return {
        data: await Promise.all(rows.map((row) => this.messageDto(row))),
        meta: {
          beforeSequence: before,
          previousSequence: Number(rows[0]?.sequence ?? before),
          hasMore: rows.length === pageSize,
        },
      };
    }
    const after =
      afterValue === undefined
        ? 0
        : this.page(afterValue, Number.MAX_SAFE_INTEGER, true);
    const rows = await this.messages
      .createQueryBuilder("m")
      .where("m.conversationId = :id AND m.sequence > :after", {
        id: conversation.id,
        after,
      })
      .orderBy("m.sequence", "ASC")
      .take(pageSize)
      .getMany();
    return {
      data: await Promise.all(rows.map((row) => this.messageDto(row))),
      meta: {
        afterSequence: after,
        nextSequence: Number(rows.at(-1)?.sequence ?? after),
        hasMore: rows.length === pageSize,
      },
    };
  }

  async send(
    auth: CustomerAuthContext,
    conversationId: string,
    input: unknown,
  ) {
    const conversation = await this.accessConversation(auth, conversationId);
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new BadRequestException("Body phải là object JSON.");
    const value = input as Record<string, unknown>;
    if (
      Object.keys(value).some(
        (key) => !["clientMessageId", "body"].includes(key),
      ) ||
      typeof value.clientMessageId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(value.clientMessageId) ||
      typeof value.body !== "string" ||
      !value.body.trim() ||
      value.body.length > 4000
    ) {
      throw new BadRequestException(
        "Tin nhắn cần clientMessageId UUID và body từ 1 đến 4.000 ký tự.",
      );
    }
    const existing = await this.messages.findOne({
      where: {
        conversationId,
        senderId: auth.userId,
        clientMessageId: value.clientMessageId,
      },
    });
    if (existing) {
      if (existing.body !== value.body)
        throw new ConflictException(
          "clientMessageId đã được dùng với nội dung khác.",
        );
      if (
        (await this.attachments.count({
          where: { messageId: existing.id },
        })) !== 0
      )
        throw new ConflictException(
          "clientMessageId đã được dùng cho tin nhắn có ảnh.",
        );
      return { data: await this.messageDto(existing), replayed: true };
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const convRepo = manager.getRepository(ConversationEntity);
      const msgRepo = manager.getRepository(MessageEntity);
      const locked = await convRepo.findOne({
        where: { id: conversation.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!locked) throw new NotFoundException("Không tìm thấy hội thoại.");
      const duplicate = await msgRepo.findOne({
        where: {
          conversationId,
          senderId: auth.userId,
          clientMessageId: value.clientMessageId as string,
        },
      });
      if (duplicate) {
        if (duplicate.body !== value.body)
          throw new ConflictException(
            "clientMessageId đã được dùng với nội dung khác.",
          );
        if (
          (await manager
            .getRepository(MessageAttachmentEntity)
            .count({ where: { messageId: duplicate.id } })) !== 0
        )
          throw new ConflictException(
            "clientMessageId đã được dùng cho tin nhắn có ảnh.",
          );
        return { message: duplicate, statusChanged: false };
      }
      if (locked.status === "CLOSED" && auth.roles.includes("OWNER"))
        throw new ConflictException(
          "Hội thoại đang đóng; hãy mở lại trước khi gửi tin.",
        );
      const statusChanged =
        locked.status === "CLOSED" && auth.roles.includes("CUSTOMER");
      if (statusChanged) locked.status = "OPEN";
      const message = msgRepo.create({
        id: randomUUID(),
        conversationId,
        sequence: Number(locked.lastSequence) + 1,
        senderId: auth.userId,
        clientMessageId: value.clientMessageId as string,
        type: "TEXT",
        body: value.body as string,
      });
      const inserted = await msgRepo.save(message);
      locked.lastSequence = inserted.sequence;
      locked.lastMessageAt = inserted.createdAt;
      await convRepo.save(locked);
      return { message: inserted, statusChanged };
    });
    return {
      data: await this.messageDto(result.message),
      replayed: false,
      ...(result.statusChanged
        ? { conversation: { id: conversationId, status: "OPEN" } }
        : {}),
    };
  }

  async sendWithImages(
    auth: CustomerAuthContext,
    conversationId: string,
    input: unknown,
    files: IncomingChatFile[],
  ) {
    const conversation = await this.accessConversation(auth, conversationId);
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new BadRequestException("Form data không hợp lệ.");
    const value = input as Record<string, unknown>;
    const body = value.body === undefined ? "" : value.body;
    if (
      Object.keys(value).some(
        (key) => !["clientMessageId", "body"].includes(key),
      ) ||
      typeof value.clientMessageId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(value.clientMessageId) ||
      typeof body !== "string" ||
      body.length > 4000 ||
      (!body.trim() && files.length === 0)
    ) {
      throw new BadRequestException(
        "Cần clientMessageId UUID và text tối đa 4.000 ký tự hoặc ít nhất một ảnh.",
      );
    }
    if (files.length < 1 || files.length > 5)
      throw new BadRequestException("Tin nhắn ảnh cần từ 1 đến 5 ảnh.");
    if (files.reduce((total, file) => total + file.size, 0) > 25 * 1024 * 1024)
      throw new PayloadTooLargeException("Tổng dung lượng ảnh vượt 25 MB.");
    const hashes = files.map((file) =>
      createHash("sha256").update(file.buffer).digest("hex"),
    );
    const existing = await this.messages.findOne({
      where: {
        conversationId,
        senderId: auth.userId,
        clientMessageId: value.clientMessageId,
      },
    });
    if (existing)
      return {
        data: await this.replayImageMessage(existing, body, hashes),
        replayed: true,
      };

    const stored = [] as Awaited<ReturnType<typeof storeChatImage>>[];
    let committed = false;
    try {
      for (const file of files) stored.push(await storeChatImage(file.buffer));
      const result = await this.dataSource.transaction(async (manager) => {
        const convRepo = manager.getRepository(ConversationEntity);
        const msgRepo = manager.getRepository(MessageEntity);
        const attachmentRepo = manager.getRepository(MessageAttachmentEntity);
        const locked = await convRepo.findOne({
          where: { id: conversation.id },
          lock: { mode: "pessimistic_write" },
        });
        if (!locked) throw new NotFoundException("Không tìm thấy hội thoại.");
        const duplicate = await msgRepo.findOne({
          where: {
            conversationId,
            senderId: auth.userId,
            clientMessageId: value.clientMessageId as string,
          },
        });
        if (duplicate) {
          const existingFiles = await attachmentRepo.find({
            where: { messageId: duplicate.id },
            order: { sortOrder: "ASC" },
          });
          if (
            duplicate.body !== body ||
            existingFiles.length !== stored.length ||
            existingFiles.some((file, i) => file.sha256 !== hashes[i])
          )
            throw new ConflictException(
              "clientMessageId đã được dùng với payload khác.",
            );
          return { message: duplicate, replayed: true, statusChanged: false };
        }
        if (locked.status === "CLOSED" && auth.roles.includes("OWNER"))
          throw new ConflictException(
            "Hội thoại đang đóng; hãy mở lại trước khi gửi tin.",
          );
        const statusChanged =
          locked.status === "CLOSED" && auth.roles.includes("CUSTOMER");
        if (statusChanged) locked.status = "OPEN";
        const message = msgRepo.create({
          id: randomUUID(),
          conversationId,
          sequence: Number(locked.lastSequence) + 1,
          senderId: auth.userId,
          clientMessageId: value.clientMessageId as string,
          type: "IMAGE",
          body: body as string,
        });
        const saved = await msgRepo.save(message);
        await attachmentRepo.save(
          stored.map((file, sortOrder) =>
            attachmentRepo.create({ ...file, messageId: saved.id, sortOrder }),
          ),
        );
        locked.lastSequence = saved.sequence;
        locked.lastMessageAt = saved.createdAt;
        await convRepo.save(locked);
        return { message: saved, replayed: false, statusChanged };
      });
      committed = true;
      if (result.replayed)
        await Promise.all(
          stored.map((file) => deleteChatImage(file.objectKey)),
        );
      return {
        data: await this.messageDto(result.message),
        replayed: result.replayed,
        ...(result.statusChanged
          ? { conversation: { id: conversationId, status: "OPEN" } }
          : {}),
      };
    } catch (error) {
      if (!committed)
        await Promise.all(
          stored.map((file) => deleteChatImage(file.objectKey)),
        );
      throw error;
    }
  }

  async attachmentFor(auth: CustomerAuthContext, attachmentId: string) {
    const attachment = await this.attachments.findOne({
      where: { id: attachmentId },
    });
    if (!attachment) throw new NotFoundException("Không tìm thấy ảnh.");
    const message = await this.messages.findOne({
      where: { id: attachment.messageId },
    });
    if (!message) throw new NotFoundException("Không tìm thấy ảnh.");
    await this.accessConversation(auth, message.conversationId);
    const fullPath = chatImagePath(attachment.objectKey);
    let info;
    try {
      info = await stat(fullPath);
    } catch {
      throw new NotFoundException("Tệp ảnh không còn tồn tại.");
    }
    if (!info.isFile() || info.size !== attachment.size)
      throw new InternalServerErrorException("Tệp ảnh không hợp lệ.");
    return {
      stream: createReadStream(fullPath),
      mime: attachment.mime,
      size: attachment.size,
    };
  }

  private async replayImageMessage(
    message: MessageEntity,
    body: string,
    hashes: string[],
  ) {
    const existing = await this.attachments.find({
      where: { messageId: message.id },
      order: { sortOrder: "ASC" },
    });
    if (
      message.body !== body ||
      existing.length !== hashes.length ||
      existing.some((file, i) => file.sha256 !== hashes[i])
    )
      throw new ConflictException(
        "clientMessageId đã được dùng với payload khác.",
      );
    return this.messageDto(message);
  }

  async markRead(
    auth: CustomerAuthContext,
    conversationId: string,
    sequenceValue: unknown,
  ) {
    const conversation = await this.accessConversation(auth, conversationId);
    const sequence = Number(sequenceValue);
    if (
      !Number.isSafeInteger(sequence) ||
      sequence < 0 ||
      sequence > Number(conversation.lastSequence)
    )
      throw new BadRequestException("sequence không hợp lệ.");
    const lastReadSequence = await this.dataSource.transaction(
      async (manager) => {
        const conversationRepo = manager.getRepository(ConversationEntity);
        const lockedConversation = await conversationRepo.findOne({
          where: { id: conversationId },
          lock: { mode: "pessimistic_write" },
        });
        if (!lockedConversation)
          throw new NotFoundException("Không tìm thấy hội thoại.");
        const repo = manager.getRepository(ConversationReadEntity);
        const previous = await repo.findOne({
          where: { conversationId, userId: auth.userId },
          lock: { mode: "pessimistic_write" },
        });
        if (previous) {
          previous.lastReadSequence = Math.max(
            previous.lastReadSequence,
            sequence,
          );
          await repo.save(previous);
          return previous.lastReadSequence;
        }
        await repo.save(
          repo.create({
            id: randomUUID(),
            conversationId,
            userId: auth.userId,
            lastReadSequence: sequence,
          }),
        );
        return sequence;
      },
    );
    const unread = await this.unreadCount(auth.userId, [conversationId]);
    return {
      data: {
        conversationId,
        lastReadSequence,
        unreadCount: unread.get(conversationId) ?? 0,
      },
    };
  }

  async setStatus(
    auth: CustomerAuthContext,
    conversationId: string,
    statusValue: unknown,
  ) {
    this.requireOwner(auth);
    if (statusValue !== "OPEN" && statusValue !== "CLOSED")
      throw new BadRequestException("status chỉ nhận OPEN hoặc CLOSED.");
    const conversation = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ConversationEntity);
      const row = await repo.findOne({
        where: { id: conversationId },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) throw new NotFoundException("Không tìm thấy hội thoại.");
      row.status = statusValue;
      return repo.save(row);
    });
    return { data: this.conversationDto(conversation) };
  }

  private async accessConversation(
    auth: CustomerAuthContext,
    id: string,
  ): Promise<ConversationEntity> {
    let conversation: ConversationEntity | null;
    if (auth.roles.includes("OWNER")) {
      conversation = await this.conversations.findOne({ where: { id } });
    } else if (auth.roles.includes("CUSTOMER")) {
      const profile = await this.profiles.getOrCreate(auth);
      conversation = await this.conversations.findOne({
        where: { id, customerId: profile.id },
      });
    } else
      throw new ForbiddenException("Chỉ CUSTOMER và OWNER được dùng chat.");
    if (!conversation) throw new NotFoundException("Không tìm thấy hội thoại.");
    return conversation;
  }

  private requireOwner(auth: CustomerAuthContext) {
    if (!auth.roles.includes("OWNER"))
      throw new ForbiddenException("Chỉ OWNER được xem inbox.");
  }
  private async unreadCount(
    userId: string,
    conversationIds: string[],
  ): Promise<Map<string, number>> {
    if (conversationIds.length === 0) return new Map();
    const rows = await this.messages
      .createQueryBuilder("m")
      .leftJoin(
        ConversationReadEntity,
        "r",
        "r.conversation_id = m.conversation_id AND r.user_id = :userId",
        { userId },
      )
      .select("m.conversationId", "conversationId")
      .addSelect("COUNT(*)", "count")
      .where("m.conversationId IN (:...conversationIds)", { conversationIds })
      .andWhere("m.senderId <> :userId", { userId })
      .andWhere("m.sequence > COALESCE(r.last_read_sequence, 0)")
      .groupBy("m.conversationId")
      .getRawMany<{ conversationId: string; count: string }>();
    return new Map(rows.map((row) => [row.conversationId, Number(row.count)]));
  }
  private conversationDto(row: ConversationEntity) {
    return {
      id: row.id,
      customerId: row.customerId,
      status: row.status,
      lastSequence: Number(row.lastSequence),
      lastMessageAt: row.lastMessageAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
  private async messageDto(row: MessageEntity) {
    const files = await this.attachments.find({
      where: { messageId: row.id },
      order: { sortOrder: "ASC" },
    });
    return {
      id: row.id,
      conversationId: row.conversationId,
      sequence: Number(row.sequence),
      senderId: row.senderId,
      clientMessageId: row.clientMessageId,
      type: row.type,
      body: row.body,
      attachments: files.map((file) => ({
        id: file.id,
        mime: file.mime,
        size: file.size,
        url: `/api/v1/chat/attachments/${file.id}`,
      })),
      createdAt: row.createdAt,
    };
  }
  private page(value: string, max: number, zero = false): number {
    if (!/^\d+$/.test(value))
      throw new BadRequestException("Tham số phân trang không hợp lệ.");
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1) || n > max)
      throw new BadRequestException("Tham số phân trang ngoài giới hạn.");
    return n;
  }
}
