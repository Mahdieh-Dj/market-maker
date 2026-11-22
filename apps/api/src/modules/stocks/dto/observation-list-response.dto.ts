import { ApiProperty } from '@nestjs/swagger';
import { ObservationResultDto } from './observation-result.dto';

export class StockObservationDto extends ObservationResultDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: [String], description: 'Generated alert texts; delivery is not confirmed.' }) messages!: string[];
}

export class ObservationListResponseDto {
  @ApiProperty({ type: [StockObservationDto] }) items!: StockObservationDto[];
  @ApiProperty() page!: number;
  @ApiProperty({ enum: [10] }) pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty() totalPages!: number;
}
