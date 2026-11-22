import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Stock } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListStocksDto } from './dto/list-stocks.dto';
import { StockListResponseDto } from './dto/stock-list-response.dto';
import { CreateStockDto } from './dto/create-stock.dto';
import { UpdateStockDto } from './dto/update-stock.dto';

const PAGE_SIZE = 10;

@Injectable()
export class StocksService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(stock: Stock) {
    return {
      id: stock.id, name: stock.name, code: stock.code, isActive: stock.isActive,
      minBubbleRange: stock.minBubbleRange.toString(), maxBubbleRange: stock.maxBubbleRange.toString(),
      lastPrice: stock.lastPrice?.toString() ?? null, lastBubble: stock.lastBubble?.toString() ?? null,
    };
  }

  private writeError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw new ConflictException('سهمی با این کد قبلاً ثبت شده است.');
      if (error.code === 'P2025') throw new NotFoundException('سهم موردنظر پیدا نشد.');
    }
    throw error;
  }

  async update(id: string, dto: UpdateStockDto) {
    try {
      const updated = await this.prisma.$transaction(async tx => {
        const existing = await tx.stock.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('سهم موردنظر پیدا نشد.');
        const min = dto.minBubbleRange ?? existing.minBubbleRange;
        const max = dto.maxBubbleRange ?? existing.maxBubbleRange;
        if (new Prisma.Decimal(min).gt(max)) {
          throw new BadRequestException('حداقل حباب نباید بیشتر از حداکثر حباب باشد.');
        }
        return tx.stock.update({ where: { id }, data: dto });
      });
      return this.serialize(updated);
    } catch (error) { this.writeError(error); }
  }

  async create(dto: CreateStockDto) {
    if (new Prisma.Decimal(dto.minBubbleRange).gt(dto.maxBubbleRange)) {
      throw new BadRequestException('حداقل حباب نباید بیشتر از حداکثر حباب باشد.');
    }
    try {
      const stock = await this.prisma.stock.create({ data: dto });
      return this.serialize(stock);
    } catch (error) {
      this.writeError(error);
    }
  }

  async list(query: ListStocksDto): Promise<StockListResponseDto> {
    const search = query.search;
    const where = search ? { OR: [{ name: { contains: search } }, { code: { contains: search } }] } : {};
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.stock.count({ where }),
      this.prisma.stock.findMany({
        where, orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE,
        select: { id: true, name: true, code: true, isActive: true, minBubbleRange: true, maxBubbleRange: true, lastPrice: true, lastBubble: true },
      }),
    ]);
    return {
      items: rows.map(stock => ({
        ...stock,
        minBubbleRange: stock.minBubbleRange.toString(),
        maxBubbleRange: stock.maxBubbleRange.toString(),
        lastPrice: stock.lastPrice?.toString() ?? null,
        lastBubble: stock.lastBubble?.toString() ?? null,
      })),
      page: query.page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE),
    };
  }
}
