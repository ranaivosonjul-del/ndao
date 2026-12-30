import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Repository } from 'typeorm';
import { AdminGuard, CurrentAdmin, SuperAdminGuard } from '../auth/auth';
import { AdminRole } from '../common/enums';
import { findOr404, ListQuery, paginate } from '../common/list';
import { Name } from '../common/validators';
import { Admin } from '../database/entities';

class AdminDto {
  @IsEmail() @MaxLength(190) email: string;
  @Name() fullName: string;
  @IsString() @MinLength(10) @MaxLength(72) password: string;
  @IsOptional() @IsEnum(AdminRole) role?: AdminRole;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateAdminDto extends PartialType(AdminDto, { skipNullProperties: false }) {}

class AdminQuery extends ListQuery {
  @IsOptional() @IsEnum(AdminRole) role?: AdminRole;
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
}

@Controller('admin/admins')
// L'ordre compte : l'authentification renseigne req.admin avant le contrôle du rôle.
@UseGuards(AdminGuard, SuperAdminGuard)
export class AdminsController {
  constructor(@InjectRepository(Admin) private readonly admins: Repository<Admin>) {}

  @Get()
  list(@Query() query: AdminQuery) {
    const qb = this.admins.createQueryBuilder('a').orderBy('a.fullName');
    if (query.role) qb.andWhere('a.role = :role', { role: query.role });
    if (query.isActive) qb.andWhere('a.isActive = :active', { active: query.isActive === 'true' });
    return paginate(qb, query, ['a.fullName', 'a.email']);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return findOr404(this.admins, { where: { id } });
  }

  @Post()
  async create(@Body() { password, ...dto }: AdminDto) {
    const saved = await this.admins.save(
      this.admins.create({
        ...dto,
        email: dto.email.toLowerCase(),
        passwordHash: await bcrypt.hash(password, 12),
      }),
    );
    return this.get(saved.id);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() { password, ...dto }: UpdateAdminDto,
    @CurrentAdmin() me: Admin,
  ) {
    const admin = await this.get(id);
    const losesSuperAdmin =
      dto.isActive === false || (dto.role !== undefined && dto.role !== AdminRole.SUPER_ADMIN);
    if (id === me.id && losesSuperAdmin) {
      throw new BadRequestException('Vous ne pouvez pas désactiver ou rétrograder votre propre compte');
    }
    Object.assign(admin, dto);
    if (dto.email) admin.email = dto.email.toLowerCase();
    if (password) admin.passwordHash = await bcrypt.hash(password, 12);
    if (password || dto.isActive === false) admin.tokenVersion += 1;
    await this.admins.save(admin);
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number, @CurrentAdmin() me: Admin) {
    if (id === me.id) throw new BadRequestException('Vous ne pouvez pas supprimer votre propre compte');
    await this.admins.remove(await this.get(id));
  }
}
