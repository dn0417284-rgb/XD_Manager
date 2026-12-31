import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  CatalogAccessGuard,
  CatalogRoles,
} from "../../auth/catalog-access.guard";
import { parseCategoryInput } from "./categories.dto";
import { CategoriesService } from "./categories.service";

@Controller("categories")
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post()
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  create(@Body() body: unknown) {
    return this.service.create(parseCategoryInput(body));
  }

  @Patch(":id")
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  update(@Param("id") id: string, @Body() body: unknown) {
    return this.service.update(id, parseCategoryInput(body, true));
  }

  @Delete(":id")
  @UseGuards(CatalogAccessGuard)
  @CatalogRoles("OWNER")
  remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
