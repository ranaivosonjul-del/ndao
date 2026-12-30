import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { NotFoundException } from '@nestjs/common';
import { Brackets, ObjectLiteral, Repository, SelectQueryBuilder, FindOneOptions } from 'typeorm';

export class ListQuery {
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  limit?: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** Recherche plein-texte simple + pagination pour les listes d'administration. */
export async function paginate<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  query: ListQuery,
  searchColumns: string[],
): Promise<Page<T>> {
  if (query.q?.trim()) {
    const term = `%${query.q.trim().replace(/[\\%_]/g, '\\$&')}%`;
    qb.andWhere(
      new Brackets((where) => {
        for (const column of searchColumns) where.orWhere(`${column} ILIKE :term`, { term });
      }),
    );
  }
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const [items, total] = await qb
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();
  return { items, total, page, limit };
}

export async function findOr404<T extends ObjectLiteral>(
  repo: Repository<T>,
  options: FindOneOptions<T>,
): Promise<T> {
  const entity = await repo.findOne(options);
  if (!entity) throw new NotFoundException('Élément introuvable');
  return entity;
}

export const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 150) || 'fiche';

export async function uniqueSlug<T extends ObjectLiteral>(repo: Repository<T>, name: string) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; await repo.createQueryBuilder('e').where('e.slug = :slug', { slug }).getExists(); i++) {
    slug = `${base}-${i}`;
  }
  return slug;
}
