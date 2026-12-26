import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  CatalogAccessGuard,
  CatalogRoles,
} from "../../auth/catalog-access.guard";
import { DemandsService } from "./demands.service";

@Controller("product-demands")
export class DemandsController {
  constructor(private readonly demands: DemandsService) {}

  @Post()
  async record(
    @Body() body: unknown,
    @Headers("x-authenticated-user-id") userId?: string,
  ) {
    const keyword = (body as { keyword?: unknown } | null)?.keyword;
    return { data: await this.demands.record(keyword, userId) };
  }

  @Get()
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  async list(@Query("limit") limit?: string) {
    const parsed = limit && /^\d+$/.test(limit) ? Number(limit) : 100;
    return { data: await this.demands.list(parsed) };
  }
}
