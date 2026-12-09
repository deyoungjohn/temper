import WebSocket from "ws";

export interface WsTickEvent {
  channel: "G1" | "G2";
  poolAddress: string;
  priceUsd: number;
  volumeUsd?: number;
  timestampSec: number;
}

export interface MarketDataWsOptions {
  wsUrl?: string;
  apiKey?: string;
  poolAddresses: string[];
  onTick: (tick: WsTickEvent) => void;
  onStatus?: (msg: string) => void;
}

export class MarketDataWsManager {
  private ws: WebSocket | null = null;
  private stopped = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly wsUrl: string;
  private readonly apiKey: string;
  private readonly poolAddresses: string[];
  private readonly onTick: (tick: WsTickEvent) => void;
  private readonly onStatus: (msg: string) => void;

  constructor(options: MarketDataWsOptions) {
    this.wsUrl = (options.wsUrl ?? process.env.MARKET_DATA_WS_URL ?? "").trim();
    this.apiKey = (options.apiKey ?? process.env.MARKET_DATA_API_KEY ?? "").trim();
    this.poolAddresses = options.poolAddresses;
    this.onTick = options.onTick;
    this.onStatus = options.onStatus ?? ((m) => console.log(`[ws-manager] ${m}`));
  }

  get isConfigured(): boolean {
    return Boolean(this.wsUrl && this.apiKey);
  }

  start(): void {
    this.stopped = false;
    if (!this.isConfigured) {
      this.onStatus("MARKET_DATA_WS_URL or MARKET_DATA_API_KEY unset; running in standby/fixture mode.");
      return;
    }
    this.connect();
  }

  private connect(): void {
    if (this.stopped) return;
    this.ws = new WebSocket(this.wsUrl);

    this.ws.on("open", () => {
      this.reconnectAttempt = 0;
      this.onStatus(`Connected to WS; subscribing to ${this.poolAddresses.length} pools (G1/G2).`);
      for (const poolAddress of this.poolAddresses) {
        this.ws?.send(
          JSON.stringify({
            command: "subscribe",
            identifier: JSON.stringify({ channel: "OnchainSimpleTokenPrice", pool: poolAddress }),
          })
        );
        this.ws?.send(
          JSON.stringify({
            command: "subscribe",
            identifier: JSON.stringify({ channel: "OnchainTrade", pool: poolAddress }),
          })
        );
      }
    });

    this.ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          channel?: string;
          pool?: string;
          price_usd?: number;
          volume_usd?: number;
          timestamp?: number;
        };
        if (msg.pool && typeof msg.price_usd === "number") {
          this.onTick({
            channel: msg.channel === "OnchainTrade" ? "G2" : "G1",
            poolAddress: msg.pool,
            priceUsd: msg.price_usd,
            volumeUsd: msg.volume_usd,
            timestampSec: msg.timestamp ?? Math.floor(Date.now() / 1000),
          });
        }
      } catch {
        // Ignore heartbeat/control frames
      }
    });

    this.ws.on("close", () => {
      if (this.stopped) return;
      const delayMs = Math.min(30_000, 1000 * Math.pow(2, this.reconnectAttempt));
      this.reconnectAttempt += 1;
      this.onStatus(`WS closed; reconnecting in ${delayMs}ms.`);
      this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
    });

    this.ws.on("error", (err) => {
      this.onStatus(`WS error: ${err.message}`);
    });
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
