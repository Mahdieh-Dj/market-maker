import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, ValidateIf } from 'class-validator';
import { CreateStockDto } from './create-stock.dto';

// Do not inherit the create-time active default on a partial update.
export class UpdateStockDto extends PartialType(OmitType(CreateStockDto, ['isActive'] as const), { skipNullProperties: false }) {
  @ApiPropertyOptional({ type: Boolean })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
