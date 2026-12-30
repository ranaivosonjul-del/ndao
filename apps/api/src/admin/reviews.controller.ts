import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { findOr404, ListQuery, paginate } from '../common/list';
import { Review } from '../database/entities';

class ReviewQuery extends ListQuery {
  @IsOptional() @IsIn(['true', 'false']) isPublished?: string;
}

class ReviewPatch {
  @IsBoolean() isPublished: boolean;
}

/** Modération des avis : un avis n'apparaît sur le site qu'après publication. */
@Controller('admin/reviews')
@AdminOnly()
export class ReviewsController {
  constructor(@InjectRepository(Review) private readonly reviews: Repository<Review>) {}

  @Get()
  list(@Query() query: ReviewQuery) {
    const qb = this.reviews
      .createQueryBuilder('v')
      .leftJoin('v.reservation', 'r')
      .addSelect(['r.reference', 'r.customerName'])
      .orderBy('v.createdAt', 'DESC');
    if (query.isPublished) qb.andWhere('v.isPublished = :p', { p: query.isPublished === 'true' });
    return paginate(qb, query, ['v.comment', 'v.displayName', 'r.reference']);
  }

  @Patch(':id')
  async publish(@Param('id', ParseIntPipe) id: number, @Body() dto: ReviewPatch) {
    const review = await findOr404(this.reviews, { where: { id } });
    review.isPublished = dto.isPublished;
    return this.reviews.save(review);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.reviews.remove(await findOr404(this.reviews, { where: { id } }));
  }
}
