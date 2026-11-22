import { Injectable } from '@nestjs/common';
import { GetActiveStocksUsecase } from 'src/modules/stock/usecase/get-active-stocks.usecase';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ObservationUsecase {
  constructor(
    private readonly getActiveStocksUsecase: GetActiveStocksUsecase,
    private readonly prisma: PrismaService,
  ) {}
  private readonly baseUrl: string = 'https://cdn.tsetmc.com/api';

  async getEtfs(): Promise<EtfResult[]> {
    const stocks = await this.getActiveStocksUsecase.execute();
    const etfs = await Promise.all(
      stocks.map(async ({ id, name, code }) => {
        const [fundRes, closingRes] = await Promise.all([
          fetch(`${this.baseUrl}/Fund/GetETFByInsCode/${code}`),
          fetch(`${this.baseUrl}/ClosingPrice/GetClosingPriceInfo/${code}`),
        ]);

        const fund = (await fundRes.json()) as FundResponse;
        const closingPrice = (await closingRes.json()) as ClosingPriceResponse;

        const bubble =
          ((closingPrice.closingPriceInfo.pClosing - fund.etf.pRedTran) /
            fund.etf.pRedTran) *
          100;

        const blobData = JSON.stringify({
          fund: fund.etf,
          closingPrice: closingPrice.closingPriceInfo,
        });

        await this.prisma.stock.update({
          where: { id },
          data: { lastBlob: blobData, lastBlobAt: new Date() },
        });

        return {
          name,
          code: code as InsCode,
          fund: fund.etf,
          closingPrice: closingPrice.closingPriceInfo,
          bubble,
        };
      }),
    );

    return etfs.sort((a, b) => b.bubble - a.bubble);
  }
}

export type InsCode = `${number}`;

export interface FundResponse {
  etf: {
    insCode: InsCode;
    deven: number;
    hEven: number;
    pRedTran: number;
    pSubTran: number;
    iClose: number;
  };
}

export interface ClosingPriceResponse {
  closingPriceInfo: {
    instrumentState: {
      idn: number;
      dEven: number;
      hEven: number;
      insCode: InsCode | null;
      lVal18AFC: string | null;
      lVal30: string | null;
      cEtaval: string;
      realHeven: number;
      underSupervision: number;
      cEtavalTitle: string;
    };
    instrument: unknown | null;
    lastHEven: number;
    finalLastDate: number;
    nvt: number;
    mop: number;
    pRedTran: number;
    thirtyDayClosingHistory: unknown | null;
    priceChange: number;
    priceMin: number;
    priceMax: number;
    priceYesterday: number;
    priceFirst: number;
    last: boolean;
    id: number;
    insCode: InsCode;
    dEven: number;
    hEven: number;
    pClosing: number;
    iClose: boolean;
    yClose: boolean;
    pDrCotVal: number;
    zTotTran: number;
    qTotTran5J: number;
    qTotCap: number;
  };
}

export interface FundItem {
  name: string;
  code: InsCode;
}

export interface EtfResult {
  name: string;
  code: InsCode;
  fund: FundResponse['etf'];
  closingPrice: ClosingPriceResponse['closingPriceInfo'];
  bubble: number;
}
