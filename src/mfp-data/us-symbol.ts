export interface USMarket {
  symbol: string;
  market_id: string;
  coin: string;
  leverage: number;
  provider: 'binance' | 'hyperliquid' |'veranta';
}

export interface Candle_itf {
  symbol: string;
  openTime: number;
  closeTime: number;
  datetime: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}
export function formatExchangeDate(timestamp: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp));

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:00`;
}
export const us_symbol_coins: USMarket[] = [
  {
    symbol: 'AAPL',
    market_id: 'hyperliquid|xyz:AAPL',
    coin: 'xyz:AAPL',
    leverage: 5,
    provider: 'hyperliquid',
  },
  {
    symbol: 'TSLA',
    market_id: 'binance|TSLAUSDT',
    coin: 'TSLAUSDT',
    leverage: 5,
    provider: 'binance',
  },
];

interface Candle {
  symbol?: string;
  openTime?: number;
  closeTime?: number;
  datetime: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

export function combineCandles(data1: Candle[], source2: Candle[], limit = 700): any[] {
  const map = new Map<string, Candle>();

  source2.forEach((candle) => map.set(candle.datetime, candle));
  data1.forEach((candle) => map.set(candle.datetime, candle));

  return Array.from(map.values())
    .sort((a, b) => b.datetime.localeCompare(a.datetime))
    .slice(0, limit);
}


export const us_perps_rb = [
  'TSLA',
  'NVDA',
  'GOLD',
  'HOOD',
  'INTC',
  'PLTR',
  'COIN',
  'META',
  'AAPL',
  'MSFT',
  'ORCL',
  'GOOGL',
  'AMZN',
  'AMD',
  'MU',
  'SNDK',
  'MSTR',
  'CRCL',
  'NFLX',
  'COST',
  'LLY',
  'TSM',
  'RIVN',
  'BABA',
  'CRWV',
  'URNM',
  'GME',
  'EWY',
  'EWJ',
  'HIMS',
  'DKNG',
  'XLE',
  'BX',
  'PURRDAT',
  'MRVL',
  'RKLB',
  'BIRD',
  'DRAM',
  'CBRS',
  'EWZ',
  'ZM',
  'EBAY',
  'ARM',
  'EWT',
  'SPCX',
  'ASML',
  'BB',
  'DELL',
  'IBM',
  'AVGO',
  'NOW',
  'NBIS',
  'WDC',
  'NOK',
  'SMH',
  'BE',
  'QCOM',
  'STRC',
  'BOT',
  'AMAT',
  'SHAZ',
  'SKHY',
  'KSTR',
  'GEV',
  'KORU',
  'LYTE',
  'NCLD',
  'SOXL',
  'MAGS',
  'IREN',
  'NET',
  'CRWD',
  'RDDT',
  'AAOI',
  'MRNA',
  'XBI',
  'BMNR',
  'SNXX',
  'CVX',
  'TLT',
  'LRCX',
  'UMC',
  'TWST',
  'GLW',
  'MUU',
  'ICE',
  'IONQ',
  'GPRO',
  'SKHX',
  'COHR',
  'CRDO',
  'STX',
  'VST',
  'TER',
  'CIEN',
  'MELI',
  'SMCI',
  'IGV',
  'SOFI',
  'TTWO',
  'CIFR',
  'GDX',
];