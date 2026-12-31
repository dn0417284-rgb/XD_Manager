import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  CatalogAccessGuard,
  CatalogRoles,
} from "../../auth/catalog-access.guard";
import { parseProductInput } from "./products.dto";
import { ProductsService } from "./products.service";

@Controller("products")
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get("suggest")
  suggest(@Query("q") q?: string) {
    return this.service.suggest(typeof q === "string" ? q : "");
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  create(@Body() body: unknown) {
    return this.service.create(parseProductInput(body));
  }

  @Patch(":id")
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  update(@Param("id") id: string, @Body() body: unknown) {
    return this.service.update(id, parseProductInput(body, true));
  }

  @Delete(":id")
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
