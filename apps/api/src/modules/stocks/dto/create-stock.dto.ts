import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const decimal = ({ value }: { value: unknown }) => typeof value === 'number' ? String(value) : trim({ value });

export class CreateStockDto {
  @ApiPropertyOptional({ default: true, type: Boolean })
  @IsBoolean()
  isActive: boolean = true;

  @ApiProperty({ example: 'فولاد مبارکه اصفهان', maxLength: 200 })
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().replace(/ي/g, 'ی').replace(/ك/g, 'ک') : value)
  @IsString()
  @Length(1, 200)
  name!: string;

  @ApiProperty({ example: 'IRO1FOLD0001', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  code!: string;

  @ApiProperty({ example: '-3', type: String, description: 'Decimal string or JSON number, percentage. Must be <= maxBubbleRange.', maxLength: 32 })
  @Transform(decimal)
  @IsString()
  @MaxLength(32)
  @Matches(/^[+-]?\d+(?:\.\d+)?$/)
  minBubbleRange!: string;

  @ApiProperty({ example: '3', type: String, description: 'Decimal string or JSON number, percentage.', maxLength: 32 })
  @Transform(decimal)
  @IsString()
  @MaxLength(32)
  @Matches(/^[+-]?\d+(?:\.\d+)?$/)
  maxBubbleRange!: string;
}
