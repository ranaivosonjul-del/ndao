import { Body, Controller, Get, Put } from '@nestjs/common';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AdminOnly } from '../auth/auth';
import { SettingsService } from '../booking/settings.service';
import { Int, Text, Trim } from '../common/validators';

class SettingsDto {
  /** Numéro MVola qui reçoit les paiements. */
  @IsOptional() @Trim() @IsString() @Matches(/^(\+?[0-9 ().-]{7,25})?$/, { message: 'Numéro MVola invalide' })
  mvolaNumber?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(150) mvolaName?: string;
  @IsOptional() @Int(1, 100) depositPercent?: number;
  @IsOptional() @Text(20_000) termsFr?: string;
  @IsOptional() @Text(20_000) termsEn?: string;
}

@Controller('admin/settings')
@AdminOnly()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Put()
  update(@Body() dto: SettingsDto) {
    return this.settings.update(dto);
  }
}
