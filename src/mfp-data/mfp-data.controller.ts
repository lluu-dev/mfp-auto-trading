import { Controller, Get, Post, Body, Patch, Param, Delete, BadRequestException } from '@nestjs/common';
import { Stock_1m_SService } from './mfp-data.service';

@Controller('mfp-data')
export class MfpDataController {

  constructor(private readonly stockTestService: Stock_1m_SService) {}



  @Get('/:timeframe/:symbol')
  async getLatest(
    @Param('symbol') symbol: string,
    @Param('timeframe') timeframe: string,
  ) {
    return this.stockTestService.getCommbine(symbol);
  }

  @Get('/length/:timeframe/:symbol')
  async getLatestLength(
    @Param('symbol') symbol: string,
    @Param('timeframe') timeframe: string,
  ) {
    const data = await this.stockTestService.getCommbine(symbol);

    return {
      length: data.length,
      lastIndex: data.at(-1) ?? null,
      mostIndext: data.at(0) ?? null,
    };
  }
}
