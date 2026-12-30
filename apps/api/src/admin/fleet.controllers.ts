/** Chauffeurs et véhicules (avec photos et périodes d'indisponibilité). */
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
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { AvailabilityService } from '../booking/availability.service';
import { today } from '../common/dates';
import { BlockReason, ResourceStatus, VehicleType } from '../common/enums';
import { findOr404, ListQuery, paginate, uniqueSlug } from '../common/list';
import { PhotoUpload, removePhotos, savePhotos } from '../common/uploads';
import { Int, IsDay, Money, Name, Text, Trim } from '../common/validators';
import { AvailabilityBlock, Driver, Vehicle } from '../database/entities';

const Phone = () => Matches(/^\+?[0-9 ().-]{7,25}$/, { message: 'Numéro de téléphone invalide' });

class DriverDto {
  @Name() fullName: string;
  @Trim() @IsString() @Phone() phone: string;
  @IsArray() @ArrayUnique() @IsIn(['FR', 'EN', 'MG'], { each: true }) languages: string[];
  @IsOptional() @Int(0, 70) yearsExperience?: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateDriverDto extends PartialType(DriverDto, { skipNullProperties: false }) {}

class DriverQuery extends ListQuery {
  @IsOptional() @IsIn(['FR', 'EN', 'MG']) language?: string;
  @IsOptional() @IsIn(['true', 'false']) isAvailable?: string;
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
}

@Controller('admin/drivers')
@AdminOnly()
export class DriversController {
  constructor(@InjectRepository(Driver) private readonly drivers: Repository<Driver>) {}

  @Get()
  list(@Query() query: DriverQuery) {
    const qb = this.drivers.createQueryBuilder('d').orderBy('d.fullName');
    if (query.language) qb.andWhere('d.languages::jsonb @> CAST(:language AS jsonb)', { language: JSON.stringify([query.language]) });
    if (query.isAvailable) qb.andWhere('d.isAvailable = :available', { available: query.isAvailable === 'true' });
    if (query.isActive) qb.andWhere('d.isActive = :active', { active: query.isActive === 'true' });
    return paginate(qb, query, ['d.fullName', 'd.phone']);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return findOr404(this.drivers, { where: { id } });
  }

  @Post()
  create(@Body() dto: DriverDto) {
    return this.drivers.save(this.drivers.create(dto));
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDriverDto) {
    await this.drivers.save(Object.assign(await this.get(id), dto));
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    const driver = await this.get(id);
    const photo = driver.photoUrl;
    await this.drivers.remove(driver);
    await removePhotos([photo]);
  }

  @Post(':id/photos')
  @PhotoUpload()
  async upload(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Express.Multer.File[]) {
    const driver = await this.get(id);
    const previous = driver.photoUrl;
    driver.photoUrl = (await savePhotos(files?.slice(0, 1)))[0];
    await this.drivers.save(driver);
    await removePhotos([previous]);
    return driver;
  }

  @Delete(':id/photos')
  async removePhoto(@Param('id', ParseIntPipe) id: number) {
    const driver = await this.get(id);
    await removePhotos([driver.photoUrl]);
    driver.photoUrl = null;
    return this.drivers.save(driver);
  }
}

class VehicleDto {
  @Name() name: string;
  @IsEnum(VehicleType) type: VehicleType;
  @IsOptional() @Text() descriptionFr?: string;
  @IsOptional() @Text() descriptionEn?: string;
  @Int(1, 60) passengerCapacity: number;
  @IsOptional() @Int(0, 100) luggageCapacity?: number;
  @IsOptional() @IsBoolean() airConditioning?: boolean;
  @IsOptional() @IsBoolean() roofRack?: boolean;
  @IsOptional() @IsBoolean() wifi?: boolean;
  @IsOptional() @Int(0, 4) spareWheels?: number;
  @IsOptional() @IsBoolean() fuelIncluded?: boolean;
  @Money() dailyRateEur: number;
  @Money() dailyRateMga: number;
  @IsOptional() @Int(0, 2000) includedKmPerDay?: number;
  @IsOptional() @Money() extraKmRateEur?: number;
  @IsOptional() @Money() extraKmRateMga?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(80, { each: true })
  allowedZones?: string[];
  @IsOptional() @IsEnum(ResourceStatus) status?: ResourceStatus;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Int(1) driverId?: number | null;
}
class UpdateVehicleDto extends PartialType(VehicleDto, { skipNullProperties: false }) {}

class VehicleQuery extends ListQuery {
  @IsOptional() @IsEnum(VehicleType) type?: VehicleType;
  @IsOptional() @IsIn(['DISPONIBLE', 'RESERVE', 'MAINTENANCE']) availability?: string;
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
}

class BlockDto {
  @IsDay() startDate: string;
  @IsDay() endDate: string;
  @IsOptional() @IsIn([BlockReason.MANUAL, BlockReason.MAINTENANCE]) reason?: BlockReason;
  @IsOptional() @Text(255) note?: string;
}

@Controller('admin/vehicles')
@AdminOnly()
export class VehiclesController {
  constructor(
    @InjectRepository(Vehicle) private readonly vehicles: Repository<Vehicle>,
    @InjectRepository(Driver) private readonly drivers: Repository<Driver>,
    @InjectRepository(AvailabilityBlock) private readonly blocks: Repository<AvailabilityBlock>,
    private readonly availability: AvailabilityService,
  ) {}

  private present(vehicle: Vehicle, busy: Set<number>) {
    const availability =
      vehicle.status === ResourceStatus.MAINTENANCE ? 'MAINTENANCE' : busy.has(vehicle.id) ? 'RESERVE' : 'DISPONIBLE';
    return { ...vehicle, availability };
  }

  @Get()
  async list(@Query() query: VehicleQuery) {
    const busy = await this.availability.busyVehicleIds(today());
    const qb = this.vehicles.createQueryBuilder('v').leftJoinAndSelect('v.driver', 'driver').orderBy('v.name');
    if (query.type) qb.andWhere('v.type = :type', { type: query.type });
    if (query.isActive) qb.andWhere('v.isActive = :active', { active: query.isActive === 'true' });
    if (query.availability === 'MAINTENANCE') {
      qb.andWhere('v.status = :maintenance', { maintenance: ResourceStatus.MAINTENANCE });
    } else if (query.availability) {
      qb.andWhere('v.status = :ok', { ok: ResourceStatus.AVAILABLE });
      const ids = [...busy];
      if (query.availability === 'RESERVE') qb.andWhere('v.id IN (:...ids)', { ids: ids.length ? ids : [0] });
      else if (ids.length) qb.andWhere('v.id NOT IN (:...ids)', { ids });
    }
    const page = await paginate(qb, query, ['v.name', 'driver.fullName']);
    return { ...page, items: page.items.map((v) => this.present(v, busy)) };
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    const vehicle = await findOr404(this.vehicles, { where: { id }, relations: { driver: true } });
    return this.present(vehicle, await this.availability.busyVehicleIds(today()));
  }

  private async assertDriver(driverId: number | null | undefined, vehicleId?: number) {
    if (!driverId) return;
    if (!(await this.drivers.existsBy({ id: driverId }))) throw new BadRequestException('Chauffeur introuvable');
    const other = await this.vehicles.findOneBy({ driverId });
    if (other && other.id !== vehicleId) {
      throw new ConflictException(`Ce chauffeur est déjà attitré à « ${other.name} »`);
    }
  }

  @Post()
  async create(@Body() dto: VehicleDto) {
    await this.assertDriver(dto.driverId);
    const saved = await this.vehicles.save(
      this.vehicles.create({
        ...dto,
        descriptionFr: dto.descriptionFr ?? '',
        descriptionEn: dto.descriptionEn ?? '',
        allowedZones: dto.allowedZones ?? [],
        photos: [],
        slug: await uniqueSlug(this.vehicles, dto.name),
      }),
    );
    return this.get(saved.id);
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVehicleDto) {
    const vehicle = await findOr404(this.vehicles, { where: { id } });
    await this.assertDriver(dto.driverId, id);
    await this.vehicles.save(Object.assign(vehicle, dto));
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    const vehicle = await findOr404(this.vehicles, { where: { id } });
    const upcoming = await this.blocks.countBy({
      vehicleId: id,
      reason: BlockReason.RESERVATION,
      endDate: MoreThanOrEqual(today()),
    });
    if (upcoming) {
      throw new ConflictException('Ce véhicule a des réservations confirmées à venir : désactivez-le plutôt');
    }
    const photos = vehicle.photos;
    await this.vehicles.remove(vehicle);
    await removePhotos(photos);
  }

  @Post(':id/photos')
  @PhotoUpload()
  async upload(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Express.Multer.File[]) {
    const vehicle = await findOr404(this.vehicles, { where: { id } });
    vehicle.photos = [...vehicle.photos, ...(await savePhotos(files))];
    await this.vehicles.save(vehicle);
    return this.get(id);
  }

  @Delete(':id/photos')
  async removePhoto(@Param('id', ParseIntPipe) id: number, @Body('url') url: string) {
    const vehicle = await findOr404(this.vehicles, { where: { id } });
    if (vehicle.photos.includes(url)) {
      vehicle.photos = vehicle.photos.filter((p) => p !== url);
      await this.vehicles.save(vehicle);
      await removePhotos([url]);
    }
    return this.get(id);
  }

  @Get(':id/blocks')
  listBlocks(@Param('id', ParseIntPipe) id: number) {
    return this.blocks.find({
      where: { vehicleId: id },
      relations: { reservation: true },
      order: { startDate: 'ASC' },
    });
  }

  private async assertFree(vehicleId: number, dto: BlockDto, ignoreBlockId?: number) {
    if (dto.endDate < dto.startDate) throw new BadRequestException('La fin précède le début');
    const others = await this.blocks.findBy({ vehicleId });
    if (others.some((b) => b.id !== ignoreBlockId && b.startDate <= dto.endDate && b.endDate >= dto.startDate)) {
      throw new ConflictException('Cette période chevauche une indisponibilité existante');
    }
  }

  @Post(':id/blocks')
  async addBlock(@Param('id', ParseIntPipe) id: number, @Body() dto: BlockDto) {
    await findOr404(this.vehicles, { where: { id } });
    await this.assertFree(id, dto);
    return this.blocks.save(this.blocks.create({ ...dto, reason: dto.reason ?? BlockReason.MANUAL, vehicleId: id }));
  }

  private async manualBlock(vehicleId: number, blockId: number) {
    const block = await findOr404(this.blocks, { where: { id: blockId, vehicleId } });
    if (block.reservationId) throw new ConflictException('Cette période se gère depuis la réservation');
    return block;
  }

  @Patch(':id/blocks/:blockId')
  async updateBlock(
    @Param('id', ParseIntPipe) id: number,
    @Param('blockId', ParseIntPipe) blockId: number,
    @Body() dto: BlockDto,
  ) {
    const block = await this.manualBlock(id, blockId);
    await this.assertFree(id, dto, blockId);
    return this.blocks.save(Object.assign(block, dto));
  }

  @Delete(':id/blocks/:blockId')
  @HttpCode(204)
  async removeBlock(@Param('id', ParseIntPipe) id: number, @Param('blockId', ParseIntPipe) blockId: number) {
    await this.blocks.remove(await this.manualBlock(id, blockId));
  }
}
