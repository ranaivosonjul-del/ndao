import { applyDecorators } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateBy,
} from 'class-validator';
import { isValidDate } from './dates';

export const IsDay = () =>
  ValidateBy({
    name: 'isDay',
    validator: {
      validate: (v) => typeof v === 'string' && isValidDate(v),
      defaultMessage: (args) => `${args?.property} doit être une date AAAA-MM-JJ`,
    },
  });

export const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export const Name = (max = 150) => applyDecorators(Trim(), IsString(), MinLength(1), MaxLength(max));

export const Text = (max = 5000) => applyDecorators(IsString(), MaxLength(max));

export const Int = (min = 0, max = 100_000) => applyDecorators(Type(() => Number), IsInt(), Min(min), Max(max));

export const Money = () =>
  applyDecorators(Type(() => Number), IsNumber({ maxDecimalPlaces: 2 }), Min(0), Max(9_999_999_999));
