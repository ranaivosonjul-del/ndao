/** Circuits et étapes ordonnées. */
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
  Put,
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
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { CircuitsSummaryService } from '../booking/circuit-summary.service';
import { RoadCondition, RoadType } from '../common/enums';
import { findOr404, ListQuery, paginate, uniqueSlug } from '../common/list';
import { PhotoUpload, removePhotos, savePhotos } from '../common/uploads';
import { Int, Name, Text } from '../common/validators';
import { Accommodation, Circuit, CircuitStage, City } from '../database/entities';

class CircuitDto {
  @Name() nameFr: string;
  @Name() nameEn: string;
  @IsOptional() @Text() descriptionFr?: string;
  @IsOptional() @Text() descriptionEn?: string;
  @Int(1, 60) durationDays: number;
  @IsOptional() @IsEnum(RoadType) roadType?: RoadType;
  @IsOptional() @IsBoolean() recommends4x4?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
class UpdateCircuitDto extends PartialType(CircuitDto, { skipNullProperties: false }) {}

class CircuitQuery extends ListQuery {
  @IsOptional() @IsEnum(RoadType) roadType?: RoadType;
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
}

class StageDto {
  @Int(1) fromCityId: number;
  @Int(1) toCityId: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(5000) distanceKm: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(200) durationHours: number;
  @IsOptional() @IsEnum(RoadCondition) roadCondition?: RoadCondition;
  @IsOptional() @Int(0, 30) nights?: number;
  @IsOptional() @Int(1) accommodationId?: number | null;
}
class UpdateStageDto extends PartialType(StageDto, { skipNullProperties: false }) {}

class ReorderDto {
  @IsArray() @ArrayUnique() @IsInt({ each: true }) ids: number[];
}

@Controller('admin/circuits')
@AdminOnly()
export class CircuitsController {
  constructor(
    @InjectRepository(Circuit) private readonly circuits: Repository<Circuit>,
    @InjectRepository(CircuitStage) private readonly stages: Repository<CircuitStage>,
    @InjectRepository(City) private readonly cities: Repository<City>,
    @InjectRepository(Accommodation) private readonly accommodations: Repository<Accommodation>,
    private readonly summaries: CircuitsSummaryService,
  ) {}

  @Get()
  async list(@Query() query: CircuitQuery) {
    const qb = this.circuits.createQueryBuilder('c').orderBy('c.nameFr');
    if (query.roadType) qb.andWhere('c.roadType = :roadType', { roadType: query.roadType });
    if (query.isActive) qb.andWhere('c.isActive = :active', { active: query.isActive === 'true' });
    const page = await paginate(qb, query, ['c.nameFr', 'c.nameEn']);
    const totals = await this.summaries.totals(page.items.map((c) => c.id), { publicOnly: false });
    return { ...page, items: page.items.map((c) => ({ ...c, ...totals.get(c.id) })) };
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    const circuit = await findOr404(this.circuits, {
      where: { id },
      relations: { stages: { fromCity: true, toCity: true, accommodation: true } },
      order: { stages: { position: 'ASC' } },
    });
    const totals = await this.summaries.totals([id], { publicOnly: false });
    return { ...circuit, ...totals.get(id) };
  }

  @Post()
  async create(@Body() dto: CircuitDto) {
    const saved = await this.circuits.save(
      this.circuits.create({
        ...dto,
        descriptionFr: dto.descriptionFr ?? '',
        descriptionEn: dto.descriptionEn ?? '',
        photos: [],
        slug: await uniqueSlug(this.circuits, dto.nameFr),
      }),
    );
    return this.get(saved.id);
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCircuitDto) {
    const circuit = await findOr404(this.circuits, { where: { id } });
    await this.circuits.save(Object.assign(circuit, dto));
    return this.get(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    const circuit = await findOr404(this.circuits, { where: { id } });
    const photos = circuit.photos;
    await this.circuits.remove(circuit);
    await removePhotos(photos);
  }

  @Post(':id/photos')
  @PhotoUpload()
  async upload(@Param('id', ParseIntPipe) id: number, @UploadedFiles() files: Express.Multer.File[]) {
    const circuit = await findOr404(this.circuits, { where: { id } });
    circuit.photos = [...circuit.photos, ...(await savePhotos(files))];
    await this.circuits.save(circuit);
    return this.get(id);
  }

  @Delete(':id/photos')
  async removePhoto(@Param('id', ParseIntPipe) id: number, @Body('url') url: string) {
    const circuit = await findOr404(this.circuits, { where: { id } });
    if (circuit.photos.includes(url)) {
      circuit.photos = circuit.photos.filter((p) => p !== url);
      await this.circuits.save(circuit);
      await removePhotos([url]);
    }
    return this.get(id);
  }

  /* ---------- Étapes ---------- */

  private async assertStageLinks(stage: CircuitStage) {
    if (stage.fromCityId === stage.toCityId) {
      throw new BadRequestException('Le départ et l’arrivée doivent être différents');
    }
    for (const id of [stage.fromCityId, stage.toCityId]) {
      if (!(await this.cities.existsBy({ id }))) throw new BadRequestException('Ville introuvable');
    }
    if (stage.accommodationId && !(await this.accommodations.existsBy({ id: stage.accommodationId }))) {
      throw new BadRequestException('Hébergement introuvable');
    }
  }

  @Post(':id/stages')
  async addStage(@Param('id', ParseIntPipe) id: number, @Body() dto: StageDto) {
    await findOr404(this.circuits, { where: { id } });
    const last = await this.stages.findOne({ where: { circuitId: id }, order: { position: 'DESC' } });
    const stage = this.stages.create({ ...dto, circuitId: id, position: (last?.position ?? 0) + 1 });
    await this.assertStageLinks(stage);
    await this.stages.save(stage);
    return this.get(id);
  }

  @Put(':id/stages/order')
  async reorder(@Param('id', ParseIntPipe) id: number, @Body() { ids }: ReorderDto) {
    const stages = await this.stages.findBy({ circuitId: id });
    if (ids.length !== stages.length || !stages.every((s) => ids.includes(s.id))) {
      throw new BadRequestException('La liste doit contenir exactement les étapes du circuit');
    }
    await this.stages.manager.transaction(async (manager) => {
      for (const [index, stageId] of ids.entries()) {
        await manager.update(CircuitStage, { id: stageId, circuitId: id }, { position: index + 1 });
      }
    });
    return this.get(id);
  }

  @Patch(':id/stages/:stageId')
  async updateStage(
    @Param('id', ParseIntPipe) id: number,
    @Param('stageId', ParseIntPipe) stageId: number,
    @Body() dto: UpdateStageDto,
  ) {
    const stage = await findOr404(this.stages, { where: { id: stageId, circuitId: id } });
    Object.assign(stage, dto);
    await this.assertStageLinks(stage);
    await this.stages.save(stage);
    return this.get(id);
  }

  @Delete(':id/stages/:stageId')
  async removeStage(@Param('id', ParseIntPipe) id: number, @Param('stageId', ParseIntPipe) stageId: number) {
    await this.stages.remove(await findOr404(this.stages, { where: { id: stageId, circuitId: id } }));
    const rest = await this.stages.find({ where: { circuitId: id }, order: { position: 'ASC' } });
    await this.stages.save(rest.map((s, i) => Object.assign(s, { position: i + 1 })));
    return this.get(id);
  }
}
