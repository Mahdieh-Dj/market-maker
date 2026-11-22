import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { ListStocksDto } from './dto/list-stocks.dto';
import { StockDto, StockListResponseDto } from './dto/stock-list-response.dto';
import { CreateStockDto } from './dto/create-stock.dto';
import { StocksService } from './stocks.service';
import { UpdateStockDto } from './dto/update-stock.dto';
import { StockObservationService } from './stock-observation.service';
import { ObservationResultDto } from './dto/observation-result.dto';
import { ListObservationsDto } from './dto/list-observations.dto';
import { ObservationListResponseDto } from './dto/observation-list-response.dto';

@ApiTags('Stocks')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('stocks')
export class StocksController {
  constructor(private readonly stocks: StocksService, private readonly observation: StockObservationService) {}

  @Get('observations')
  @ApiOperation({ summary: 'List observation reports, newest first, with 10 reports per page' })
  @ApiOkResponse({ type: ObservationListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid page query' })
  @ApiUnauthorizedResponse({ description: 'Valid session required' })
  listObservations(@Query() query: ListObservationsDto) { return this.observation.list(query); }

  @Post('observe')
  @HttpCode(200)
  @ApiOperation({ summary: 'Run the scheduled market update immediately for all active stocks' })
  @ApiOkResponse({ type: ObservationResultDto })
  @ApiConflictResponse({ description: 'A manual or scheduled observation is already running' })
  @ApiUnauthorizedResponse({ description: 'Valid session required' })
  observe() { return this.observation.refresh(); }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a stock, including its active status; omitted fields remain unchanged' })
  @ApiOkResponse({ type: StockDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or minimum greater than maximum' })
  @ApiConflictResponse({ description: 'Stock code already exists' })
  @ApiNotFoundResponse({ description: 'Stock not found' })
  @ApiUnauthorizedResponse({ description: 'Valid session required' })
  update(@Param('id') id: string, @Body() dto: UpdateStockDto) { return this.stocks.update(id, dto); }

  @Post()
  @ApiOperation({ summary: 'Create a stock with a name, unique code, and bubble range' })
  @ApiCreatedResponse({ type: StockDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or minimum greater than maximum' })
  @ApiConflictResponse({ description: 'Stock code already exists' })
  @ApiUnauthorizedResponse({ description: 'Valid session required' })
  create(@Body() dto: CreateStockDto) { return this.stocks.create(dto); }

  @Get()
  @ApiOperation({ summary: 'List stocks, ordered by name, with 10 stocks per page' })
  @ApiOkResponse({ type: StockListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid page or search query' })
  @ApiUnauthorizedResponse({ description: 'Valid session required' })
  list(@Query() query: ListStocksDto) { return this.stocks.list(query); }
}
