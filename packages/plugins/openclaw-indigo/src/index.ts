import { Type } from "@sinclair/typebox";
import axios, { type AxiosInstance } from "axios";
import {
  markdownAdapter,
  formatPrice,
  formatPriceList,
  formatTVL,
  formatError,
  type PriceData,
  type TVLData,
  type FormatAdapter,
} from "@indigoprotocol/shared";

// The v3 indexer serves from /api. Paths carry their own version where the
// route needs one (`/v3/analytics/tvl`) and are unversioned otherwise
// (`/assets`), so the base URL must stop at `/api`.
const DEFAULT_BASE_URL = "https://analytics.indigoprotocol.io/api";

// iAssets, ADA and INDY all use 6 decimals on-chain.
const DECIMALS = 1e6;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function text(value: string) {
  return { content: [{ type: "text" as const, text: value }] };
}

function errText(adapter: FormatAdapter, message: string, code?: string) {
  return text(formatError(adapter, { message, code }));
}

/**
 * Drop a trailing API version from a configured indexer URL. `/api/v1` was
 * this plugin's default and config placeholder until the v3 launch retired
 * it, so existing configs still carry it; with it every route 404s.
 */
function normalizeIndexerUrl(url: string): string {
  const trimmed = url.replace(/\/+$/, "");
  const withoutVersion = trimmed.replace(/\/v\d+$/, "");
  if (withoutVersion !== trimmed) {
    console.warn(
      `[openclaw-indigo] indexerUrl "${url}" ends in an API version; using "${withoutVersion}".`
    );
  }
  return withoutVersion;
}

// ---------------------------------------------------------------------------
// Addresses — the v3 indexer keys owners by payment key hash
// ---------------------------------------------------------------------------

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function bech32Polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= BECH32_GENERATOR[i];
    }
  }
  return chk;
}

/** Decode a bech32 string to bytes, or null if it is malformed. */
function bech32Bytes(input: string): Uint8Array | null {
  const str = input.toLowerCase();
  const sep = str.lastIndexOf("1");
  if (sep < 1 || sep + 7 > str.length) return null;
  const hrp = str.slice(0, sep);
  const data: number[] = [];
  for (const c of str.slice(sep + 1)) {
    const v = BECH32_CHARSET.indexOf(c);
    if (v === -1) return null;
    data.push(v);
  }
  const expanded = [
    ...[...hrp].map((c) => c.charCodeAt(0) >> 5),
    0,
    ...[...hrp].map((c) => c.charCodeAt(0) & 31),
  ];
  if (bech32Polymod([...expanded, ...data]) !== 1) return null;

  // 5-bit groups -> bytes
  const bytes: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const v of data.slice(0, -6)) {
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

/**
 * Payment key hash for a bech32 Shelley address (`addr1…` / `addr_test1…`) or
 * a 56-char hex hash passed as-is; null when the input is neither.
 */
function paymentCredential(input: string): string | null {
  const value = input.trim();
  if (/^[0-9a-fA-F]{56}$/.test(value)) return value.toLowerCase();
  if (!/^addr(_test)?1/i.test(value)) return null;
  const bytes = bech32Bytes(value);
  // Header byte, then the 28-byte payment credential.
  if (!bytes || bytes.length < 29) return null;
  return Buffer.from(bytes.subarray(1, 29)).toString("hex");
}

// ---------------------------------------------------------------------------
// Prices — v3 publishes each iAsset's price per collateral asset
// ---------------------------------------------------------------------------

// Entry from GET /asset-prices: the iAsset price denominated in
// `collateral_asset` ("" = ADA, otherwise hex `policy.tokenName`).
interface RawAssetPrice {
  asset: string;
  collateral_asset: string;
  price: string;
}

interface PriceBook {
  /** Price of one unit of `asset` in ADA. */
  inAda(asset: string): number | undefined;
  /** Price of one unit of `asset` in units of `collateral`. */
  inCollateral(asset: string, collateral: string): number | undefined;
}

/**
 * Not every iAsset has an ADA-denominated entry, and which pairs the oracle
 * publishes changes over time. Any asset priced both in ADA and in another
 * collateral gives that collateral's ADA rate (iADA, pegged to ADA, is the
 * preferred bridge), which lets every entry be expressed in ADA — and from
 * there in any other collateral.
 */
function buildPriceBook(entries: RawAssetPrice[]): PriceBook {
  const direct = new Map<string, number>();
  for (const e of entries) {
    const price = Number(e.price);
    if (price > 0) direct.set(`${e.asset}|${e.collateral_asset}`, price);
  }

  const adaPerCollateral = new Map<string, number>([["", 1]]);
  const bridges = [...entries].sort((a, b) => Number(b.asset === "iADA") - Number(a.asset === "iADA"));
  for (const e of bridges) {
    const ada = direct.get(`${e.asset}|`);
    const price = direct.get(`${e.asset}|${e.collateral_asset}`);
    if (ada !== undefined && price !== undefined && !adaPerCollateral.has(e.collateral_asset)) {
      adaPerCollateral.set(e.collateral_asset, ada / price);
    }
  }

  const inAda = (asset: string): number | undefined => {
    const ada = direct.get(`${asset}|`);
    if (ada !== undefined) return ada;
    for (const e of entries) {
      if (e.asset !== asset) continue;
      const rate = adaPerCollateral.get(e.collateral_asset);
      const price = Number(e.price);
      if (rate !== undefined && price > 0) return price * rate;
    }
    return undefined;
  };

  const inCollateral = (asset: string, collateral: string): number | undefined => {
    const exact = direct.get(`${asset}|${collateral}`);
    if (exact !== undefined) return exact;
    const ada = inAda(asset);
    const rate = adaPerCollateral.get(collateral);
    return ada !== undefined && rate !== undefined ? ada / rate : undefined;
  };

  return { inAda, inCollateral };
}

/** Token amount at on-chain precision, without trailing zeros. */
function amount(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 6 });
}

/** Human-readable collateral name: "" is ADA, otherwise the decoded token name. */
function collateralLabel(collateral: string): string {
  if (collateral === "") return "ADA";
  const tokenName = Buffer.from(collateral.split(".")[1] ?? "", "hex").toString("utf8");
  return /^[\x20-\x7e]+$/.test(tokenName) ? tokenName : collateral;
}

// ---------------------------------------------------------------------------
// CDPs
// ---------------------------------------------------------------------------

// CDP record from GET /cdps. Amounts are in smallest units.
interface RawCdp {
  output_hash: string;
  output_index: number;
  owner: string;
  asset: string;
  collateral_asset: string | null;
  collateralAmount: number;
  mintedAmount: number;
  // Accrued interest, already in iAsset smallest units.
  interest_iasset_amount: number | null;
}

// Asset state from GET /assets. Ratios are percentages and may be null while
// the indexer has not published them.
interface RawAsset {
  asset: string;
  maintenance_ratio_percentage: number | null;
  liquidation_ratio_percentage: number | null;
}

interface Cdp {
  id: string;
  owner: string;
  asset: string;
  collateralAsset: string;
  collateral: number;
  minted: number;
  /** Collateral ratio (%) against minted debt plus accrued interest. */
  ratio: number | null;
  maintenanceRatio: number | null;
  liquidationRatio: number | null;
  /** iAsset price in USD. */
  currentPrice: number | null;
}

function mapCdp(
  raw: RawCdp,
  book: PriceBook,
  assets: Map<string, RawAsset>,
  adaUsd: number
): Cdp {
  const collateralAsset = raw.collateral_asset ?? "";
  const collateral = Number(raw.collateralAmount ?? 0) / DECIMALS;
  const minted = Number(raw.mintedAmount ?? 0) / DECIMALS;
  const debt = minted + Number(raw.interest_iasset_amount ?? 0) / DECIMALS;
  const price = book.inCollateral(raw.asset, collateralAsset);
  const priceAda = book.inAda(raw.asset);
  const info = assets.get(raw.asset);

  return {
    id: `${raw.output_hash}#${raw.output_index}`,
    owner: raw.owner,
    asset: raw.asset,
    collateralAsset,
    collateral,
    minted,
    ratio: price !== undefined && debt > 0 ? (collateral / (debt * price)) * 100 : null,
    maintenanceRatio: info?.maintenance_ratio_percentage ?? null,
    liquidationRatio: info?.liquidation_ratio_percentage ?? null,
    currentPrice: priceAda !== undefined ? priceAda * adaUsd : null,
  };
}

function formatCdpList(adapter: FormatAdapter, cdps: Cdp[]): string {
  if (cdps.length === 0) return "No CDPs found.";

  const header = adapter.header(`CDPs (${cdps.length})`);
  const items = cdps.map(
    (cdp) =>
      `CDP #${cdp.id}: ${amount(cdp.collateral)} ${collateralLabel(cdp.collateralAsset)} → ${amount(cdp.minted)} ${cdp.asset} (${cdp.ratio !== null ? `${cdp.ratio.toFixed(1)}%` : "ratio n/a"})`
  );
  return `${header}\n${adapter.list(items)}`;
}

function formatCdpHealth(adapter: FormatAdapter, cdp: Cdp): string {
  const pct = (v: number | null) => (v !== null ? `${v.toFixed(1)}%` : "n/a");
  const usd = (v: number | null) => (v !== null ? `$${v.toFixed(4)}` : "n/a");

  // Liquidation sits at the liquidation ratio when the indexer publishes one,
  // otherwise at the maintenance ratio.
  const threshold = cdp.liquidationRatio ?? cdp.maintenanceRatio;
  let status: [string, "success" | "warning" | "error" | "info"] = ["Unknown", "info"];
  if (cdp.ratio !== null && cdp.maintenanceRatio !== null && threshold !== null) {
    status =
      cdp.ratio >= cdp.maintenanceRatio
        ? ["Healthy", "success"]
        : cdp.ratio >= threshold
          ? ["Warning", "warning"]
          : ["Danger", "error"];
  }

  // The ratio scales inversely with the iAsset price, so the price at which
  // it reaches the threshold is current price × ratio / threshold.
  const liquidationPrice =
    cdp.currentPrice !== null && cdp.ratio !== null && threshold
      ? (cdp.currentPrice * cdp.ratio) / threshold
      : null;

  const lines = [
    adapter.header(`CDP #${cdp.id} Health`),
    adapter.keyValue("Status", `${adapter.statusIcon(status[1])} ${status[0]}`),
    adapter.keyValue("Collateral", `${amount(cdp.collateral)} ${collateralLabel(cdp.collateralAsset)}`),
    adapter.keyValue("Minted", `${amount(cdp.minted)} ${cdp.asset}`),
    adapter.keyValue("Collateral Ratio", pct(cdp.ratio)),
    adapter.keyValue("Min Ratio", pct(cdp.maintenanceRatio)),
    adapter.keyValue("Liquidation Price", usd(liquidationPrice)),
    adapter.keyValue("Current Price", usd(cdp.currentPrice)),
  ];
  if (cdp.maintenanceRatio === null) {
    lines.push(adapter.italic(`The indexer does not publish ${cdp.asset} collateral ratios yet.`));
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Staking
// ---------------------------------------------------------------------------

// Position from GET /staking-positions. `staked_indy` is in smallest units.
interface RawStakingPosition {
  output_hash: string;
  output_index: number;
  owner: string;
  staked_indy: number;
}

function formatStakingPositions(adapter: FormatAdapter, positions: RawStakingPosition[]): string {
  if (positions.length === 0) return "No staking positions found.";

  const staked = (p: RawStakingPosition) => Number(p.staked_indy ?? 0) / DECIMALS;
  const total = positions.reduce((sum, p) => sum + staked(p), 0);
  const header = adapter.header(`Staking Positions (${positions.length})`);
  const items = positions.map(
    (p) => `#${p.output_hash}#${p.output_index}: ${amount(staked(p))} INDY`
  );
  const summary = [
    adapter.divider(),
    adapter.keyValue("Total Staked", `${amount(total)} INDY`),
  ].join("\n");
  return `${header}\n${adapter.list(items)}\n${summary}`;
}

// ---------------------------------------------------------------------------
// TVL
// ---------------------------------------------------------------------------

interface TvlPoint {
  timestamp: number;
  value: number;
}

/**
 * GET /v3/analytics/tvl returns the USD history (daily points plus a live
 * one). The 24h change compares the latest point with the one closest to a
 * day earlier, when there is one within half a day of that mark.
 */
function toTVL(data: { usd?: TvlPoint[] }): TVLData {
  const series = data.usd ?? [];
  const latest = series[series.length - 1];
  if (!latest) return { protocol: "Indigo Protocol", tvl: 0 };

  const target = latest.timestamp - 86_400;
  let previous: TvlPoint | undefined;
  for (const point of series) {
    if (point.timestamp >= latest.timestamp) continue;
    if (!previous || Math.abs(point.timestamp - target) < Math.abs(previous.timestamp - target)) {
      previous = point;
    }
  }
  const comparable =
    previous && previous.value > 0 && Math.abs(previous.timestamp - target) <= 43_200;

  return {
    protocol: "Indigo Protocol",
    tvl: Number(latest.value),
    change24h: comparable ? ((latest.value - previous!.value) / previous!.value) * 100 : undefined,
  };
}

// ---------------------------------------------------------------------------
// Plugin register function
// ---------------------------------------------------------------------------

export default function register(api: any) {
  const config = api.pluginConfig ?? {};
  const baseURL = normalizeIndexerUrl((config.indexerUrl as string) || DEFAULT_BASE_URL);
  const defaultWallet = (config.walletAddress as string) || "";

  const http: AxiosInstance = axios.create({ baseURL, timeout: 15_000 });
  const adapter = markdownAdapter;

  // -------------------------------------------------------------------------
  // Indexer reads shared by tools and commands
  // -------------------------------------------------------------------------

  async function fetchAdaUsd(): Promise<number> {
    const { data } = await http.get("/v3/analytics/ada");
    return Number((data as { price?: number }).price ?? 0);
  }

  async function fetchIndyUsd(): Promise<number> {
    const { data } = await http.get("/indy-price");
    return Number((data as { usd_price?: string }).usd_price ?? 0);
  }

  /** USD price of every iAsset that has a price on the indexer. */
  async function fetchAssetPrices(): Promise<PriceData[]> {
    const [assetsRes, pricesRes, adaUsd] = await Promise.all([
      http.get("/assets"),
      http.get("/asset-prices"),
      fetchAdaUsd(),
    ]);
    const book = buildPriceBook(pricesRes.data as RawAssetPrice[]);
    const prices: PriceData[] = [];
    for (const a of assetsRes.data as RawAsset[]) {
      const ada = book.inAda(a.asset);
      if (ada !== undefined) prices.push({ asset: a.asset, price: ada * adaUsd });
    }
    return prices;
  }

  async function fetchTVL(): Promise<TVLData> {
    const { data } = await http.get("/v3/analytics/tvl");
    return toTVL(data as { usd?: TvlPoint[] });
  }

  /** CDPs, filtered by owner payment key hash and/or iAsset name. */
  async function fetchCdps(filter: { owner?: string; asset?: string }): Promise<Cdp[]> {
    const [cdpsRes, assetsRes, pricesRes, adaUsd] = await Promise.all([
      http.get("/cdps"),
      http.get("/assets"),
      http.get("/asset-prices"),
      fetchAdaUsd(),
    ]);
    const book = buildPriceBook(pricesRes.data as RawAssetPrice[]);
    const assets = new Map((assetsRes.data as RawAsset[]).map((a) => [a.asset, a]));
    const asset = filter.asset?.toLowerCase();
    return (cdpsRes.data as RawCdp[])
      .filter((c) => !filter.owner || c.owner === filter.owner)
      .filter((c) => !asset || c.asset.toLowerCase() === asset)
      .map((c) => mapCdp(c, book, assets, adaUsd));
  }

  async function fetchStakingPositions(owner?: string): Promise<RawStakingPosition[]> {
    const { data } = await http.get("/staking-positions");
    return (data as RawStakingPosition[]).filter((p) => !owner || p.owner === owner);
  }

  const badAddress = (value: string) =>
    `"${value}" is not a Cardano address (addr1…) or payment key hash`;

  // =========================================================================
  // Agent Tools (16 read-only)
  // =========================================================================

  // 1. indigo_assets
  api.registerTool({
    name: "indigo_assets",
    description: "List all Indigo iAssets with current prices",
    parameters: Type.Object({}),
    execute: async () => {
      return text(formatPriceList(adapter, await fetchAssetPrices()));
    },
  });

  // 2. indigo_asset_price
  api.registerTool({
    name: "indigo_asset_price",
    description: "Get the price of a specific Indigo iAsset",
    parameters: Type.Object({
      asset: Type.String({ description: "iAsset name (e.g. iUSD, iBTC, iETH)" }),
    }),
    execute: async (params: { asset: string }) => {
      const match = (await fetchAssetPrices()).find(
        (p) => p.asset.toLowerCase() === params.asset.toLowerCase()
      );
      if (!match) return errText(adapter, `Asset "${params.asset}" not found`);
      return text(formatPrice(adapter, match));
    },
  });

  // 3. indigo_ada_price
  api.registerTool({
    name: "indigo_ada_price",
    description: "Get the current ADA price",
    parameters: Type.Object({}),
    execute: async () => {
      return text(formatPrice(adapter, { asset: "ADA", price: await fetchAdaUsd() }));
    },
  });

  // 4. indigo_indy_price
  api.registerTool({
    name: "indigo_indy_price",
    description: "Get the current INDY token price",
    parameters: Type.Object({}),
    execute: async () => {
      return text(formatPrice(adapter, { asset: "INDY", price: await fetchIndyUsd() }));
    },
  });

  // 5. indigo_tvl
  api.registerTool({
    name: "indigo_tvl",
    description: "Get the total value locked in Indigo Protocol",
    parameters: Type.Object({}),
    execute: async () => {
      return text(formatTVL(adapter, await fetchTVL()));
    },
  });

  // 6. indigo_protocol_stats
  api.registerTool({
    name: "indigo_protocol_stats",
    description: "Get Indigo Protocol statistics (TVL, assets, CDPs)",
    parameters: Type.Object({}),
    execute: async () => {
      const [tvl, assetsRes, cdpsRes] = await Promise.all([
        fetchTVL(),
        http.get("/assets"),
        http.get("/cdps"),
      ]);

      const assets = (assetsRes.data as unknown[]).length;
      const cdps = (cdpsRes.data as unknown[]).length;

      const lines = [
        adapter.header("Indigo Protocol Stats"),
        adapter.keyValue("TVL", `$${tvl.tvl.toLocaleString()}`),
        adapter.keyValue("iAssets", String(assets)),
        adapter.keyValue("Active CDPs", String(cdps)),
      ];
      return text(lines.join("\n"));
    },
  });

  // 7. indigo_apr_rewards
  api.registerTool({
    name: "indigo_apr_rewards",
    description: "Get current APR rewards for Indigo pools",
    parameters: Type.Object({}),
    execute: async () => {
      // v3 returns one record per reward key, e.g. sp_iUSD_indy or stake_ada.
      const { data } = await http.get("/v3/apr");
      const rows = data as { key: string; value: number }[];
      if (rows.length === 0) return text("No APR data available.");
      const items = rows.map((r) => `${r.key}: ${Number(r.value ?? 0).toFixed(2)}% APR`);
      return text(`${adapter.header("APR Rewards")}\n${adapter.list(items)}`);
    },
  });

  // 8. indigo_dex_yields
  api.registerTool({
    name: "indigo_dex_yields",
    description: "Get DEX yield farming opportunities for Indigo iAssets",
    parameters: Type.Object({}),
    execute: async () => {
      const { data } = await http.get("/v3/dex/yields");
      return text(adapter.codeBlock(JSON.stringify(data, null, 2)));
    },
  });

  // 9. indigo_cdps
  api.registerTool({
    name: "indigo_cdps",
    description: "List CDPs, optionally filtered by owner address or asset",
    parameters: Type.Object({
      owner: Type.Optional(
        Type.String({ description: "Owner wallet address to filter by" })
      ),
      asset: Type.Optional(
        Type.String({ description: "iAsset name to filter by" })
      ),
    }),
    execute: async (params: { owner?: string; asset?: string }) => {
      let owner: string | undefined;
      if (params.owner) {
        const pkh = paymentCredential(params.owner);
        if (!pkh) return errText(adapter, badAddress(params.owner));
        owner = pkh;
      }
      const cdps = await fetchCdps({ owner, asset: params.asset });
      return text(formatCdpList(adapter, cdps));
    },
  });

  // 10. indigo_cdp_health
  api.registerTool({
    name: "indigo_cdp_health",
    description:
      "Analyze health of CDPs for a given owner — shows collateral ratio, liquidation risk",
    parameters: Type.Object({
      owner: Type.String({ description: "Owner wallet address" }),
    }),
    execute: async (params: { owner: string }) => {
      const owner = paymentCredential(params.owner);
      if (!owner) return errText(adapter, badAddress(params.owner));

      const cdps = await fetchCdps({ owner });
      if (cdps.length === 0)
        return errText(adapter, "No CDPs found for this address");

      const lines = cdps.map((cdp) => formatCdpHealth(adapter, cdp));
      return text(lines.join(`\n${adapter.divider()}\n`));
    },
  });

  // 11. indigo_stability_pools
  api.registerTool({
    name: "indigo_stability_pools",
    description: "Get Indigo stability pool information",
    parameters: Type.Object({}),
    execute: async () => {
      const { data } = await http.get("/stability-pools");
      return text(adapter.codeBlock(JSON.stringify(data, null, 2)));
    },
  });

  // 12. indigo_staking_info
  api.registerTool({
    name: "indigo_staking_info",
    description: "Get INDY staking overview and statistics",
    parameters: Type.Object({}),
    execute: async () => {
      const { data } = await http.get("/v3/staking");
      return text(adapter.codeBlock(JSON.stringify(data, null, 2)));
    },
  });

  // 13. indigo_staking_positions
  api.registerTool({
    name: "indigo_staking_positions",
    description: "List INDY staking positions, optionally filtered by owner",
    parameters: Type.Object({
      owner: Type.Optional(
        Type.String({ description: "Owner wallet address to filter by" })
      ),
    }),
    execute: async (params: { owner?: string }) => {
      let owner: string | undefined;
      if (params.owner) {
        const pkh = paymentCredential(params.owner);
        if (!pkh) return errText(adapter, badAddress(params.owner));
        owner = pkh;
      }
      return text(formatStakingPositions(adapter, await fetchStakingPositions(owner)));
    },
  });

  // 14. indigo_polls
  api.registerTool({
    name: "indigo_polls",
    description: "Get current Indigo governance polls",
    parameters: Type.Object({}),
    execute: async () => {
      const { data } = await http.get("/polls/");
      return text(adapter.codeBlock(JSON.stringify(data, null, 2)));
    },
  });

  // 15. indigo_wallet_balances
  api.registerTool({
    name: "indigo_wallet_balances",
    description: "Get token balances for a Cardano wallet address",
    parameters: Type.Object({
      address: Type.String({ description: "Cardano wallet address" }),
    }),
    execute: async (params: { address: string }) => {
      const { data } = await http.get("/v3/blockfrost/balances", {
        params: { address: params.address },
      });
      return text(adapter.codeBlock(JSON.stringify(data, null, 2)));
    },
  });

  // 16. indigo_order_book
  api.registerTool({
    name: "indigo_order_book",
    description: "Get the Indigo redemption order book",
    parameters: Type.Object({}),
    execute: async () => {
      const { data } = await http.get("/v3/order-book");
      return text(adapter.codeBlock(JSON.stringify(data, null, 2)));
    },
  });

  // =========================================================================
  // Auto-reply Commands (8)
  // =========================================================================

  // /price <asset>
  api.registerCommand({
    name: "price",
    description: "Get the price of an iAsset (e.g. /price iUSD)",
    parameters: Type.Object({
      asset: Type.String({ description: "Asset name" }),
    }),
    execute: async (params: { asset: string }) => {
      try {
        const assetLower = params.asset.toLowerCase();

        if (assetLower === "ada") {
          return { text: formatPrice(adapter, { asset: "ADA", price: await fetchAdaUsd() }) };
        }

        if (assetLower === "indy") {
          return { text: formatPrice(adapter, { asset: "INDY", price: await fetchIndyUsd() }) };
        }

        const match = (await fetchAssetPrices()).find(
          (p) => p.asset.toLowerCase() === assetLower
        );
        if (!match)
          return { text: formatError(adapter, { message: `Asset "${params.asset}" not found` }) };
        return { text: formatPrice(adapter, match) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "PRICE_ERROR" }) };
      }
    },
  });

  // /prices
  api.registerCommand({
    name: "prices",
    description: "Get all iAsset prices",
    execute: async () => {
      try {
        return { text: formatPriceList(adapter, await fetchAssetPrices()) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "PRICES_ERROR" }) };
      }
    },
  });

  // /tvl
  api.registerCommand({
    name: "tvl",
    description: "Show Indigo Protocol total value locked",
    execute: async () => {
      try {
        return { text: formatTVL(adapter, await fetchTVL()) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "TVL_ERROR" }) };
      }
    },
  });

  // /balance [addr]
  api.registerCommand({
    name: "balance",
    description: "Show wallet token balances (defaults to configured wallet)",
    parameters: Type.Object({
      address: Type.Optional(
        Type.String({ description: "Cardano wallet address" })
      ),
    }),
    execute: async (params: { address?: string }) => {
      try {
        const addr = params.address || defaultWallet;
        if (!addr)
          return {
            text: formatError(adapter, {
              message: "No wallet address provided. Pass an address or set walletAddress in plugin config.",
            }),
          };
        const { data } = await http.get("/v3/blockfrost/balances", {
          params: { address: addr },
        });
        return { text: adapter.codeBlock(JSON.stringify(data, null, 2)) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "BALANCE_ERROR" }) };
      }
    },
  });

  // /cdps [owner]
  api.registerCommand({
    name: "cdps",
    description: "List CDPs (defaults to configured wallet)",
    parameters: Type.Object({
      owner: Type.Optional(
        Type.String({ description: "Owner wallet address" })
      ),
    }),
    execute: async (params: { owner?: string }) => {
      try {
        const address = params.owner || defaultWallet;
        let owner: string | undefined;
        if (address) {
          const pkh = paymentCredential(address);
          if (!pkh) return { text: formatError(adapter, { message: badAddress(address) }) };
          owner = pkh;
        }
        return { text: formatCdpList(adapter, await fetchCdps({ owner })) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "CDPS_ERROR" }) };
      }
    },
  });

  // /staking
  api.registerCommand({
    name: "staking",
    description: "Show INDY staking overview",
    execute: async () => {
      try {
        const { data } = await http.get("/v3/staking");
        return { text: adapter.codeBlock(JSON.stringify(data, null, 2)) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "STAKING_ERROR" }) };
      }
    },
  });

  // /pools
  api.registerCommand({
    name: "pools",
    description: "Show stability pool information",
    execute: async () => {
      try {
        const { data } = await http.get("/stability-pools");
        return { text: adapter.codeBlock(JSON.stringify(data, null, 2)) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "POOLS_ERROR" }) };
      }
    },
  });

  // /polls
  api.registerCommand({
    name: "polls",
    description: "Show current governance polls",
    execute: async () => {
      try {
        const { data } = await http.get("/polls/");
        return { text: adapter.codeBlock(JSON.stringify(data, null, 2)) };
      } catch (e: any) {
        return { text: formatError(adapter, { message: e.message, code: "POLLS_ERROR" }) };
      }
    },
  });

  // =========================================================================
  // Service (placeholder)
  // =========================================================================

  api.registerService({
    name: "indigo-protocol-monitor",
    description: "Indigo Protocol monitoring service",
    start: async () => {
      console.log("[openclaw-indigo] monitor service started");
    },
    stop: async () => {
      console.log("[openclaw-indigo] monitor service stopped");
    },
  });
}
