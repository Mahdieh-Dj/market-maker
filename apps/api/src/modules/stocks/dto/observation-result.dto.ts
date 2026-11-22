import { ApiProperty } from '@nestjs/swagger';

export class ObservationResultDto {
  @ApiProperty() updated!: number;
  @ApiProperty() failed!: number;
  @ApiProperty() skipped!: number;
}
