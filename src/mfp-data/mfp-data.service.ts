import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import WebSocket = require('ws');
import {
  Candle_itf,
  combineCandles,
  formatExchangeDate,
  us_symbol_coins,
  USMarket,
} from './us-symbol';

export interface CandleWithIndicators extends Candle_itf {
  macd: number | null;
  macdSignal: number | null;
  macdHistogram: number | null;
  divergence: 'bullish' | 'bearish' | null;
  macdCross: 'bullish' | 'bearish' | null;
}
@Injectable()
export class Stock_1m_SService implements OnModuleInit, OnModuleDestroy {
  constructor() {}

  private readonly logger = new Logger(Stock_1m_SService.name);

  private readonly url =
    'wss://api-stream.myfundedperpetuals.com/v1/market-data';

  private readonly markets: USMarket[] = us_symbol_coins.slice(0, 20);

  private socket?: WebSocket;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectAttempts = 0;
  private requestId = 0;
  private stopped = false;

  // Latest candles for each ticker.
  private readonly candles = new Map<string, any>();

  // Provider + exchange coin lookup.
  private readonly marketLookup = new Map<string, USMarket>(
    this.markets.map((m) => [`${m.provider}:${m.coin}`, m]),
  );


  async onModuleInit() {
    this.connect();
  }

  async onModuleDestroy() {
    this.stopped = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }

    const ws = this.socket;
    this.socket = undefined;

    if (ws) {
      ws.removeAllListeners();
      ws.close();
    }
  }

  private connect() {
    if (this.stopped) return;
    const apiKey =process.env.MFV_API
    const ws = new WebSocket(this.url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      perMessageDeflate: true,
    });
    this.socket = ws;

    ws.on('open', () => {
      if (this.stopped || this.socket !== ws) {
        ws.close();
        return;
      }

      this.logger.log('Connected to MyFundedPerps market stream');
      this.reconnectAttempts = 0;
      this.subscribeCandles(ws);
    });

    ws.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString());

        if (['sub_err', 'err'].includes(message.op)) {
          this.logger.error(`Stream error: ${JSON.stringify(message)}`);
          return;
        }

        if (message.op === 'draining') {
          this.logger.warn('Market stream is draining; reconnecting');
          ws.close();
          return;
        }

        if (message.op !== 'events' || !Array.isArray(message.events)) {
          return;
        }

        for (const event of message.events) {
          this.handleCandle(event);
        }
      } catch (error) {
        this.logger.error(`Failed to process message: ${String(error)}`);
      }
    });

    ws.on('error', (error) => {
      this.logger.error(`WebSocket error: ${error.message}`);
    });
    ws.on('upgrade', (response) => {
      const authStatus = response.headers['x-developer-feed-auth'];

      this.logger.log(
        `MFP Feed Authentication Status: ${authStatus || 'missing'}`,
      );

      if (authStatus === 'authenticated') {
        this.logger.log('✅ MFP live API key verified. Ready for cutover.');
      } else if (authStatus === 'unverified') {
        this.logger.warn(
          '⚠️ API key not verified yet. Reconnect after a few seconds.',
        );
      } else {
        this.logger.error(
          `❌ MFP Feed authentication issue: ${authStatus || 'header missing'}`,
        );
      }
    });

    ws.on('close', () => {
      if (this.socket === ws) {
        this.socket = undefined;
      }

      this.scheduleReconnect();
    });
  }

  private subscribeCandles(ws: WebSocket) {
    const groups = new Map<string, USMarket[]>();

    for (const market of this.markets) {
      const group = groups.get(market.provider) ?? [];
      group.push(market);
      groups.set(market.provider, group);
    }

    for (const [provider, markets] of groups) {
      // Keep each subscription at or below 32 symbols.
      for (let i = 0; i < markets.length; i += 32) {
        const batch = markets.slice(i, i + 32);

        const payload = {
          op: 'sub',
          id: ++this.requestId,
          channel: 'candles',
          payload: {
            symbols: batch.map((m) => m.coin),
            providers: [provider],
            intervals: ['1m'],
            historyLimit: 100, // Only 5 initial candles
          },
        };

        ws.send(JSON.stringify(payload));

        this.logger.log(
          `Subscribed to 1m candles: provider=${provider}, symbols=${batch
            .map((m) => m.coin)
            .join(', ')}`,
        );
      }
    }
  }

  private handleCandle(event: Record<string, any>) {
    if (event.interval !== '1m') return;

    const provider = String(event.provider ?? '');
    const coin = String(event.symbol ?? event.coin ?? '');
    const market = this.marketLookup.get(`${provider}:${coin}`);

    if (!market) return;

    const openTime = Number(event.openTime ?? event.open_time);
    if (!Number.isFinite(openTime)) return;

    const candle: Candle_itf = {
      symbol: market.symbol,
      openTime,
      closeTime: Number(event.closeTime ?? event.close_time ?? 0),
      datetime: formatExchangeDate(openTime),
      open: String(event.open),
      high: String(event.high),
      low: String(event.low),
      close: String(event.close),
      volume: String(event.volume ?? '0'),
    };

    const key = `${market.symbol}:1m:${openTime}`;
    const isNewCandle = !this.candles.has(key);

    // Insert or update existing candle.
    this.candles.set(key, candle);

    // Cleanup only when a new candle arrives.
    if (isNewCandle) {
      const symbolCandles = [...this.candles.entries()]
        .filter(([, c]) => c.symbol === market.symbol)
        .sort((a, b) => b[1].openTime - a[1].openTime);

      for (const [oldKey] of symbolCandles.slice(700)) {
        this.candles.delete(oldKey);
      }

      const indicators = this.calculateMACD(
        symbolCandles.map(([, candle]) => candle).reverse(),
      );

      const latest = indicators.at(-1);

      if (latest?.macdCross) {
        console.log('[MFP INDICATORS]', {
          symbol: latest.symbol,
          datetime: latest.datetime,
          // close: latest.close,
          // macd: latest.macd?.toFixed(5) ?? null,
          // signal: latest.macdSignal?.toFixed(5) ?? null,
          // histogram: latest.macdHistogram?.toFixed(5) ?? null,
          cross: latest.macdCross,
          // divergence: latest.divergence,
        });
      }
    }
  }



  private scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;

    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 25_000);
    this.reconnectAttempts++;

    this.logger.warn(`Reconnecting market stream in ${delay}ms`);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, delay);
  }

  getCandles(symbol: string, limit = 700): Candle_itf[] {
    return [...this.candles.values()]
      .filter((c) => c.symbol === symbol)
      .sort((a, b) => b.openTime - a.openTime)
      .slice(0, limit);
  }

  getMarkets(): USMarket[] {
    return this.markets;
  }

  private calculateEMA(values: (number | null)[], period: number): (number | null)[] {
    const result: (number | null)[] = Array(values.length).fill(null);
    const multiplier = 2 / (period + 1);
  
    let seed: number[] = [];
    let previous: number | null = null;
  
    for (let i = 0; i < values.length; i++) {
      const value = values[i];
  
      if (value === null || !Number.isFinite(value)) {
        seed = [];
        previous = null;
        continue;
      }
  
      if (previous === null) {
        seed.push(value);
  
        if (seed.length === period) {
          previous = seed.reduce((sum, v) => sum + v, 0) / period;
          result[i] = previous;
        }
      } else {
        previous = (value - previous) * multiplier + previous;
        result[i] = previous;
      }
    }
  
    return result;
  }
  
  private calculateMACD(candles: Candle_itf[]): CandleWithIndicators[] {
    const closes = candles.map(c => Number(c.close));
  
    const ema12 = this.calculateEMA(closes, 12);
    const ema26 = this.calculateEMA(closes, 26);
  
    const macd = closes.map((_, i) =>
      ema12[i] !== null && ema26[i] !== null
        ? ema12[i]! - ema26[i]!
        : null
    );
  
    const signal = this.calculateEMA(macd, 9);
  
    const histogram = macd.map((value, i) =>
      value !== null && signal[i] !== null
        ? value - signal[i]!
        : null
    );
  
    const result: CandleWithIndicators[] = candles.map((c, i) => {
      let macdCross: 'bullish' | 'bearish' | null = null;
    
      if (i > 0) {
        const previousMACD = macd[i - 1];
        const previousSignal = signal[i - 1];
        const currentMACD = macd[i];
        const currentSignal = signal[i];
    
        if (
          previousMACD !== null &&
          previousSignal !== null &&
          currentMACD !== null &&
          currentSignal !== null
        ) {
          if (
            previousMACD <= previousSignal &&
            currentMACD > currentSignal
          ) {
            macdCross = 'bullish';
          }
    
          if (
            previousMACD >= previousSignal &&
            currentMACD < currentSignal
          ) {
            macdCross = 'bearish';
          }
        }
      }
    
      return {
        ...c,
        macd: macd[i],
        macdSignal: signal[i],
        macdHistogram: histogram[i],
        divergence: null,
        macdCross,
      };
    });
  
    this.detectMACDDivergence(result);
  
    return result;
  }
  
  private detectMACDDivergence(
    candles: CandleWithIndicators[],
    left = 3,
    right = 3,
  ) {
    const lows: number[] = [];
    const highs: number[] = [];
  
    for (let i = left; i < candles.length - right; i++) {
      const currentLow = Number(candles[i].low);
      const currentHigh = Number(candles[i].high);
      const currentMACD = candles[i].macd;
  
      if (currentMACD === null) continue;
  
      let isLow = true;
      let isHigh = true;
  
      for (let j = i - left; j <= i + right; j++) {
        if (j === i) continue;
  
        if (Number(candles[j].low) <= currentLow) isLow = false;
        if (Number(candles[j].high) >= currentHigh) isHigh = false;
      }
  
      if (isLow) lows.push(i);
      if (isHigh) highs.push(i);
    }
  
    // Bullish divergence:
    // Price makes a lower low, MACD makes a higher low.
    for (let i = 1; i < lows.length; i++) {
      const previous = candles[lows[i - 1]];
      const current = candles[lows[i]];
  
      if (
        Number(current.low) < Number(previous.low) &&
        current.macd! > previous.macd!
      ) {
        const confirmationIndex = lows[i] + right;
  
        candles[confirmationIndex].divergence = 'bullish';
      }
    }
  
    // Bearish divergence:
    // Price makes a higher high, MACD makes a lower high.
    for (let i = 1; i < highs.length; i++) {
      const previous = candles[highs[i - 1]];
      const current = candles[highs[i]];
  
      if (
        Number(current.high) > Number(previous.high) &&
        current.macd! < previous.macd!
      ) {
        const confirmationIndex = highs[i] + right;
  
        candles[confirmationIndex].divergence = 'bearish';
      }
    }
  }
  
  async getCommbine(symbol: string, limit = 300): Promise<CandleWithIndicators[]> {
    const candles = this.getCandles(symbol, 700).reverse();
  
    if (!candles.length) return [];
  
    return this.calculateMACD(candles)
      .reverse()
      .slice(0, limit);
  }
}
