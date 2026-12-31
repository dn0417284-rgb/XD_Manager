import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { AddressesService } from "./addresses.service";

@Controller("v1/internal/customers")
export class InternalAddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get(":userId/addresses/:addressId")
  async assertAddress(
    @Req() request: Request,
    @Param("userId") userId: string,
    @Param("addressId") addressId: string,
  ) {
    const expected = Buffer.from(process.env.INTERNAL_SHARED_SECRET ?? "");
    const supplied = Buffer.from(
      typeof request.headers["x-internal-secret"] === "string"
        ? request.headers["x-internal-secret"]
        : "",
    );
    if (expected.length < 32)
      throw new ServiceUnavailableException(
        "Internal service authentication is not configured.",
      );
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(expected, supplied)
    )
      throw new UnauthorizedException();
    const address = await this.addresses.getOwnedAddressByUser(
      userId,
      addressId,
    );
    if (!address) throw new NotFoundException("Không tìm thấy địa chỉ.");
    return { valid: true, address };
  }
}
