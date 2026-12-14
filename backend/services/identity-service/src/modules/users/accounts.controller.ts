import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "./auth.types";
import type {
  CreateManagedUserDto,
  ResetPasswordDto,
  UpdateManagedUserDto,
} from "./auth.dto";
import { AccountsService } from "./accounts.service";
import { RequireRoles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";
import { SessionGuard } from "./session.guard";

@Controller("v1")
@UseGuards(SessionGuard, RolesGuard)
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get("admin/owners")
  @RequireRoles("ADMIN")
  async listOwners(
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.accounts.list("OWNER", page, pageSize);
  }

  @Post("admin/owners")
  @RequireRoles("ADMIN")
  async createOwner(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateManagedUserDto,
  ) {
    return { data: await this.accounts.create(request.auth!, "OWNER", body) };
  }

  @Patch("admin/owners/:id/status")
  @RequireRoles("ADMIN")
  async updateOwner(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: UpdateManagedUserDto,
  ) {
    if (!body || Object.keys(body).some((key) => key !== "isActive"))
      throw new BadRequestException("Chỉ được cập nhật isActive.");
    return {
      data: await this.accounts.update(request.auth!, "OWNER", id, body),
    };
  }

  @Get("staff")
  @RequireRoles("OWNER")
  async listStaff(
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.accounts.list("WAREHOUSE", page, pageSize);
  }

  @Post("staff")
  @RequireRoles("OWNER")
  async createStaff(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateManagedUserDto,
  ) {
    return {
      data: await this.accounts.create(request.auth!, "WAREHOUSE", body),
    };
  }

  @Patch("staff/:id")
  @RequireRoles("OWNER")
  async updateStaff(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: UpdateManagedUserDto,
  ) {
    return {
      data: await this.accounts.update(request.auth!, "WAREHOUSE", id, body),
    };
  }

  @Post("staff/:id/reset-password")
  @HttpCode(HttpStatus.OK)
  @RequireRoles("OWNER")
  async resetStaffPassword(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: ResetPasswordDto,
  ) {
    await this.accounts.resetWarehousePassword(
      request.auth!,
      id,
      body?.temporaryPassword,
    );
    return { data: { success: true, mustChangePassword: true } };
  }
}
