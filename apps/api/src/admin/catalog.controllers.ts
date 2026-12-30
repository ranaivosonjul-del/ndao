/** Villes, liaisons routières, hébergements et options. */
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { RouteService } from '../booking/route.service';
import { today } from '../common/dates';
import {
  AccommodationType,
  BlockReason,
  OptionCategory,
  PricingUnit,
  ResourceStatus,
  RoadCondition,
} from '../common/enums';
import { findOr404, ListQuery, paginate, uniqueSlug } from '../common/list';
import { PhotoUpload, removePhotos, savePhotos } from '../common/uploads';
import { Int, Money, Name, Text } from '../common/validators';
import {
  Accommodation,
  AvailabilityBlock,
  Circuit,
  City,
  RoadSegment,
  ServiceOption,
} from '../database/entities';

class ActiveQuery extends ListQuery {
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
}

/* ---------- Villes ---------- */

class CityDto {
  @Name(120) name: string;
  @Name(120) region: string;
  @Type(() => Number) @IsNumber() @Min(-26) @Max(-11) lat: number;
  @Type(() => Number) @IsNumber() @Min(43) @Max(51) lng: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateCityDto extends PartialType(CityDto, { skipNullProperties: false }) {}

@Controller('admin/cities')
@AdminOnly()
export class CitiesController {
  constructor(@InjectRepository(City) private readonly cities: Repository<City>) {}

  @Get()
  list(@Query() query: ActiveQuery) {
    const qb = this.cities.createQueryBuilder('c').orderBy('c.name');
    if (query.isActive) qb.andWhere('c.isActive = :active', { active: query.isActive === 'true' });
    return paginate(qb, query, ['c.name', 'c.region']);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return findOr404(this.cities, { where: { id } });
  }

  @Post()
  create(@Body() dto: CityDto) {
    return this.cities.save(this.cities.create(dto));
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCityDto) {
    await this.cities.save(Object.assign(await this.get(id), dto));
    return this.get(id);
  }

  /** Refusé (409) si la ville est utilisée par une liaison, une étape ou un hébergement. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.cities.remove(await this.get(id));
  }
}

/* ---------- Liaisons routières (distances entre villes) ---------- */

class SegmentDto {
  @Int(1) fromCityId: number;
  @Int(1) toCityId: number;
  @Type(() => Number) @IsNumber() @Min(1) @Max(5000) distanceKm: number;
  @Type(() => Number) @IsNumber() @Min(0.1) @Max(200) durationHours: number;
  @IsOptional() @IsEnum(RoadCondition) roadCondition?: RoadCondition;
  @IsOptional() @Text(60) roadName?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateSegmentDto extends PartialType(SegmentDto, { skipNullProperties: false }) {}

class SegmentQuery extends ActiveQuery {
  @IsOptional() @IsEnum(RoadCondition) roadCondition?: RoadCondition;
}

@Controller('admin/road-segments')
@AdminOnly()
export class SegmentsController {
  constructor(
    @InjectRepository(RoadSegment) private readonly segments: Repository<RoadSegment>,
    @InjectRepository(City) private readonly cities: Repository<City>,
    private readonly routes: RouteService,
  ) {}

  @Get()
  async list(@Query() query: SegmentQuery) {
    const qb = this.segments
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.fromCity', 'a')
      .leftJoinAndSelect('s.toCity', 'b')
      .orderBy('a.name')
      .addOrderBy('b.name');
    if (query.roadCondition) qb.andWhere('s.roadCondition = :condition', { condition: query.roadCondition });
    if (query.isActive) qb.andWhere('s.isActive = :active', { active: query.isActive === 'true' });
    const page = await paginate(qb, query, ['a.name', 'b.name', 's.roadName']);
    return { ...page, items: page.items.map(({ geometry, ...s }) => ({ ...s, hasGeometry: !!geometry })) };
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    const { geometry, ...segment } = await findOr404(this.segments, {
      where: { id },
      relations: { fromCity: true, toCity: true },
    });
    return { ...segment, hasGeometry: !!geometry };
  }

  private async cityPair(fromId: number, toId: number, segmentId?: number) {
    if (fromId === toId) throw new BadRequestException('Les deux villes doivent être différentes');
    const [from, to] = await Promise.all([
      this.cities.findOneBy({ id: fromId }),
      this.cities.findOneBy({ id: toId }),
    ]);
    if (!from || !to) throw new BadRequestException('Ville introuvable');
    const reverse = await this.segments.findOneBy({ fromCityId: toId, toCityId: fromId });
    if (reverse && reverse.id !== segmentId) throw new ConflictException('Cette liaison existe déjà en sens inverse');
    return { from, to };
  }

  @Post()
  async create(@Body() dto: SegmentDto) {
    const { from, to } = await this.cityPair(dto.fromCityId, dto.toCityId);
    const saved = await this.segments.save(
      this.segments.create({ ...dto, geometry: await this.routes.fetchGeometry(from, to) }),
    );
    return this.get(saved.id);
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSegmentDto) {
    const segment = await findOr404(this.segments, { where: { id } });
    const moved =
      (dto.fromCityId !== undefined && dto.fromCityId !== segment.fromCityId) ||
      (dto.toCityId !== undefined && dto.toCityId !== segment.toCityId);
    Object.assign(segment, dto);
    if (moved || !segment.geometry) {
      const { from, to } = await this.cityPair(segment.fromCityId, segment.toCityId, id);
      segment.geometry = await this.routes.fetchGeometry(from, to);
    }
    await this.segments.save(segment);
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.segments.remove(await findOr404(this.segments, { where: { id } }));
  }
}

/* ---------- Hébergements ---------- */

export const AMENITIES = [
  'wifi',
  'breakfast',
  'restaurant',
  'pool',
  'parking',
  'hot_water',
  'air_conditioning',
  'solar_power',
  'mosquito_net',
  'guide_on_site',
];

class AccommodationDto {
  @Name() name: string;
  @IsEnum(AccommodationType) type: AccommodationType;
  @Int(1) cityId: number;
  @IsOptional() @Text() descriptionFr?: string;
  @IsOptional() @Text() descriptionEn?: string;
  @Int(1, 2000) capacity: number;
  @Int(1, 1000) rooms: number;
  @Money() pricePerNightEur: number;
  @Money() pricePerNightMga: number;
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(AMENITIES, { each: true }) amenities?: string[];
  @IsOptional() @Int(1) circuitId?: number | null;
  @IsOptional() @IsEnum(ResourceStatus) status?: ResourceStatus;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateAccommodationDto extends PartialType(AccommodationDto, { skipNullProperties: false }) {}

class AccommodationQuery extends ActiveQuery {
  @IsOptional() @IsEnum(AccommodationType) type?: AccommodationType;
  @IsOptional() @Int(1) cityId?: number;
  @IsOptional() @IsEnum(ResourceStatus) status?: ResourceStatus;
}

@Controller('admin/accommodations')
@AdminOnly()
export class AccommodationsController {
  constructor(
    @InjectRepository(Accommodation) private readonly accommodations: Repository<Accommodation>,
    @InjectRepository(AvailabilityBlock) private readonly blocks: Repository<AvailabilityBlock>,
    @InjectRepository(City) private readonly cities: Repository<City>,
    @InjectRepository(Circuit) private readonly circuits: Repository<Circuit>,
  ) {}

  @Get()
  list(@Query() query: AccommodationQuery) {
    const qb = this.accommodations
      .createQueryBuilder('h')
      .leftJoinAndSelect('h.city', 'city')
      .leftJoinAndSelect('h.circuit', 'circuit')
      .orderBy('h.name');
    if (query.type) qb.andWhere('h.type = :type', { type: query.type });
    if (query.cityId) qb.andWhere('h.cityId = :cityId', { cityId: query.cityId });
    if (query.status) qb.andWhere('h.status = :status', { status: query.status });
    if (query.isActive) qb.andWhere('h.isActive = :active', { active: query.isActive === 'true' });
    return paginate(qb, query, ['h.name', 'city.name', 'city.region']);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return findOr404(this.accommodations, { where: { id }, relations: { city: true, circuit: true } });
  }

  private async assertLinks(dto: Partial<AccommodationDto>) {
    if (dto.cityId && !(await this.cities.existsBy({ id: dto.cityId }))) {
      throw new BadRequestException('Ville introuvable');
    }
    if (dto.circuitId && !(await this.circuits.existsBy({ id: dto.circuitId }))) {
      throw new BadRequestException('Circuit introuvable');
    }
  }

  @Post()
  async create(@Body() dto: AccommodationDto) {
    await this.assertLinks(dto);
    const saved = await this.accommodations.save(
      this.accommodations.create({
        ...dto,
        descriptionFr: dto.descriptionFr ?? '',
        descriptionEn: dto.descriptionEn ?? '',
        amenities: dto.amenities ?? [],
        photos: [],
        slug: await uniqueSlug(this.accommodations, dto.name),
      }),
    );
    return this.get(saved.id);
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAccommodationDto) {
    const entity = await findOr404(this.accommodations, { where: { id } });
    await this.assertLinks(dto);
    await this.accommodations.save(Object.assign(entity, dto));
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    const entity = await findOr404(this.accommodations, { where: { id } });
    const upcoming = await this.blocks.countBy({
      accommodationId: id,
      reason: BlockReason.RESERVATION,
      endDate: MoreThanOrEqual(today()),
    });
    if (upcoming) {
      throw new ConflictException('Cet hébergement a des réservations confirmées à venir : désactivez-le plutôt');
    }
    const photos = entity.photos;
    await this.accommodations.remove(entity);
    await removePhotos(photos);
  }

  @Post(':id/photos')
  @PhotoUpload()
  async upload(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Express.Multer.File[]) {
    const entity = await findOr404(this.accommodations, { where: { id } });
    entity.photos = [...entity.photos, ...(await savePhotos(files))];
    await this.accommodations.save(entity);
    return this.get(id);
  }

  @Delete(':id/photos')
  async removePhoto(@Param('id', ParseIntPipe) id: number, @Body('url') url: string) {
    const entity = await findOr404(this.accommodations, { where: { id } });
    if (entity.photos.includes(url)) {
      entity.photos = entity.photos.filter((p) => p !== url);
      await this.accommodations.save(entity);
      await removePhotos([url]);
    }
    return this.get(id);
  }
}

/* ---------- Options et services annexes ---------- */

class OptionDto {
  @Name() nameFr: string;
  @Name() nameEn: string;
  @IsEnum(OptionCategory) category: OptionCategory;
  @IsEnum(PricingUnit) pricingUnit: PricingUnit;
  @Money() priceEur: number;
  @Money() priceMga: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateOptionDto extends PartialType(OptionDto, { skipNullProperties: false }) {}

class OptionQuery extends ActiveQuery {
  @IsOptional() @IsEnum(OptionCategory) category?: OptionCategory;
}

@Controller('admin/options')
@AdminOnly()
export class OptionsController {
  constructor(@InjectRepository(ServiceOption) private readonly options: Repository<ServiceOption>) {}

  @Get()
  list(@Query() query: OptionQuery) {
    const qb = this.options.createQueryBuilder('o').orderBy('o.nameFr');
    if (query.category) qb.andWhere('o.category = :category', { category: query.category });
    if (query.isActive) qb.andWhere('o.isActive = :active', { active: query.isActive === 'true' });
    return paginate(qb, query, ['o.nameFr', 'o.nameEn']);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return findOr404(this.options, { where: { id } });
  }

  @Post()
  create(@Body() dto: OptionDto) {
    return this.options.save(this.options.create(dto));
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOptionDto) {
    await this.options.save(Object.assign(await this.get(id), dto));
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.options.remove(await this.get(id));
  }
}
