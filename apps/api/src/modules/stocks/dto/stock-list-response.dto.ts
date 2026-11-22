import { ApiProperty } from '@nestjs/swagger';

export class StockDto {
  @ApiProperty() id!: string;
  @ApiProperty({ default: true }) isActive!: boolean;
  @ApiProperty({ example: 'فولاد مبارکه اصفهان' }) name!: string;
  @ApiProperty({ example: 'IRO1FOLD0001' }) code!: string;
  @ApiProperty({ type: String, example: '-3', description: 'Exact decimal string, percentage.' }) minBubbleRange!: string;
  @ApiProperty({ type: String, example: '3' }) maxBubbleRange!: string;
  @ApiProperty({ type: String, nullable: true, example: '4820', description: 'Price in rials; null when unavailable.' }) lastPrice!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '1.24' }) lastBubble!: string | null;
}

export class StockListResponseDto {
  @ApiProperty({ type: [StockDto] }) items!: StockDto[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 10, enum: [10] }) pageSize!: number;
  @ApiProperty({ example: 23 }) total!: number;
  @ApiProperty({ example: 3 }) totalPages!: number;
}
