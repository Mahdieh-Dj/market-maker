import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

const HEADER = 'دیدبان | هشدار خروج حباب از محدوده';
const MESSAGE_LIMIT = 4096;
const REQUEST_TIMEOUT_MS = 15_000;
const numbers = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });

// User-entered fields must not introduce new lines or Bale Markdown links/styles.
function plain(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]/g, ' ').replace(/[*_`\[\]]/g, '');
}

@Injectable()
export class BaleNotificationService {
  private readonly logger = new Logger(BaleNotificationService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async prepareMessages(observed: { id: string; code: string }[]): Promise<string[]> {
    if (observed.length === 0) return [];

    // Recheck current status, code, and ranges after all market workers finish.
    const stocks = await this.prisma.stock.findMany({
      where: { isActive: true, OR: observed },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: {
        name: true, lastBubble: true,
        minBubbleRange: true, maxBubbleRange: true,
      },
    });
    const entries = stocks.flatMap(stock => {
      const bubble = stock.lastBubble;
      if (bubble === null || (bubble.gte(stock.minBubbleRange) && bubble.lte(stock.maxBubbleRange))) {
        return [];
      }
      const direction = bubble.lt(stock.minBubbleRange) ? 'کمتر از حداقل' : 'بیشتر از حداکثر';
      return [`${plain(stock.name)}\nحباب: ${numbers.format(bubble.toNumber())}٪ — ${direction}\nمحدوده مجاز: ${numbers.format(stock.minBubbleRange.toNumber())}٪ تا ${numbers.format(stock.maxBubbleRange.toNumber())}٪`];
    });
    if (entries.length === 0) return [];

    // Keep each stock together and repeat the header when the report spans messages.
    const messages: string[] = [];
    let message = HEADER;
    for (const entry of entries) {
      if (message.length + entry.length + 2 > MESSAGE_LIMIT) {
        messages.push(message);
        message = HEADER;
      }
      message += `\n\n${entry}`;
    }
    messages.push(message);
    return messages;
  }

  async notifyMessages(messages: string[]): Promise<void> {
    const token = this.config.get<string>('BALE_BOT_TOKEN')?.trim();
    const chatId = this.config.get<string>('BALE_CHAT_ID')?.trim();
    if (!token || !chatId || messages.length === 0) return;

    try {
      for (const text of messages) {
        const response = await fetch(`https://tapi.bale.ai/bot${encodeURIComponent(token)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          redirect: 'error',
        });
        if (!response.ok) throw new Error('Bale HTTP failure');
        const body: unknown = await response.json();
        if (!body || typeof body !== 'object' || !('ok' in body) || body.ok !== true) {
          throw new Error('Bale API failure');
        }
      }
    } catch {
      // Fetch errors can contain the token-bearing URL. Never log the exception or response.
      this.logger.warn('Bale bubble alert delivery failed; stock observations were retained.');
    }
  }
}
