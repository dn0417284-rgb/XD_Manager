import { Controller, Get } from '@nestjs/common';
import type { RoleEntity } from './role.entity';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get()
  async list(): Promise<{ data: RoleEntity[] }> {
    return { data: await this.service.list() };
  }
}
