import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListStocksDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 1000000, description: 'Page number. Each page contains at most 10 stocks.' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page: number = 1;

  @ApiPropertyOptional({ maxLength: 100, description: 'Search by stock name or code.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().replace(/ي/g, 'ی').replace(/ك/g, 'ک') : value)
  search?: string;
}
