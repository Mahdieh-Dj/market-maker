import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { BaleNotificationService } from "./bale-notification.service";
import { ListObservationsDto } from "./dto/list-observations.dto";

const BASE_URL = "https://cdn.tsetmc.com/api";
const CONCURRENCY = 5;
const REQUEST_TIMEOUT_MS = 15_000;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid market response");
  }
  return value as Record<string, unknown>;
}

function price(value: unknown): Prisma.Decimal {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("Invalid market price");
  }
  return new Prisma.Decimal(value);
}

@Injectable()
export class StockObservationService {
  private readonly logger = new Logger(StockObservationService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly bale: BaleNotificationService,
  ) {}

  async list(query: ListObservationsDto) {
    const pageSize = 10;
    const [total, items] = await this.prisma.$transaction([
      this.prisma.stockObservation.count(),
      this.prisma.stockObservation.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items, page: query.page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  private async fetchJson(path: string, signal: AbortSignal): Promise<unknown> {
    const response = await fetch(`${BASE_URL}/${path}`, { signal });
    if (!response.ok) throw new Error("Market request failed");
    return response.json();
  }

  @Cron("15 12-17 * * 0-3,6", {
    name: "stock-observation",
    timeZone: "Asia/Tehran",
    waitForCompletion: true,
  })
  async scheduledRefresh(): Promise<void> {
    if (this.running) return;
    try {
      await this.refresh();
    } catch {
      this.logger.error("Scheduled stock observation could not complete.");
    }
  }

  async refresh(): Promise<{
    updated: number;
    failed: number;
    skipped: number;
  }> {
    if (this.running)
      throw new ConflictException("به‌روزرسانی سهام در حال اجراست.");
    this.running = true;
    try {
      const stocks = await this.prisma.stock.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true },
      });
      let next = 0;
      let updated = 0;
      let failed = 0;
      const observed: { id: string; code: string }[] = [];
      await Promise.all(
        Array.from(
          { length: Math.min(CONCURRENCY, stocks.length) },
          async () => {
            while (next < stocks.length) {
              const stock = stocks[next++]!;
              try {
                const code = encodeURIComponent(stock.code);
                const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
                const [fund, closing] = await Promise.all([
                  this.fetchJson(`Fund/GetETFByInsCode/${code}`, signal),
                  this.fetchJson(
                    `ClosingPrice/GetClosingPriceInfo/${code}`,
                    signal,
                  ),
                ]);
                const redemption = price(record(record(fund).etf).pRedTran);
                const lastPrice = price(
                  record(record(closing).closingPriceInfo).pClosing,
                );
                if (redemption.isZero())
                  throw new Error("Zero redemption value");
                const lastBubble = lastPrice
                  .minus(redemption)
                  .div(redemption)
                  .mul(100)
                  .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
                // Ignore observations if a stock was disabled or its code changed during the fetch.
                const result = await this.prisma.stock.updateMany({
                  where: { id: stock.id, code: stock.code, isActive: true },
                  data: { lastPrice, lastBubble },
                });
                updated += result.count;
                if (result.count > 0)
                  observed.push({ id: stock.id, code: stock.code });
              } catch (e) {
                failed++;
                this.logger.warn(
                  `Market update failed for stock ${stock.name}; previous values retained.`,
                );
              }
            }
          },
        ),
      );
      this.logger.log(
        `Stock observation finished: ${updated} updated, ${failed} failed, ${stocks.length - updated - failed} skipped.`,
      );
      const result = { updated, failed, skipped: stocks.length - updated - failed };
      const messages = await this.bale.prepareMessages(observed);
      // Save the exact report before delivery so a Bale outage cannot lose it.
      await this.prisma.stockObservation.create({ data: { ...result, messages } });
      await this.bale.notifyMessages(messages);
      return result;
    } catch {
      this.logger.error("Stock observation could not complete or save its report.");
      throw new ServiceUnavailableException("به‌روزرسانی سهام انجام نشد.");
    } finally {
      this.running = false;
    }
  }
}
