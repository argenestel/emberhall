export const NS = "g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf";

const env = import.meta.env;

export const CHAIN = {
  chainId: env.VITE_CHAIN_ID || "onyx-1",
  chainName: env.VITE_CHAIN_NAME || "gno.land Onyx testnet",
  rpcUrl: env.VITE_RPC || "https://rpc.onyx.testnets.gno.land:443",
  gnoweb: env.VITE_GNOWEB || "https://onyx.testnets.gno.land",
  explorer: "https://gnoscan.io",
  faucet: "https://faucet.gno.land",
  indexer: env.VITE_INDEXER || "https://indexer.onyx.testnets.gno.land/graphql/query",
};

export const PATHS = {
  pool: `gno.land/r/${NS}/hearth/pool`,
  oracle: `gno.land/r/${NS}/hearth/oracle`,
  husd: `gno.land/r/${NS}/hearth/husd`,
  hlum: `gno.land/r/${NS}/hearth/hlum`,
  perp: `gno.land/r/${NS}/hearth/perp`,
  lendmath: `gno.land/p/${NS}/lendmath`,
};

export const HUSD_KEY = `${PATHS.husd}.HUSD`;
export const HLUM_KEY = `${PATHS.hlum}.HLUM`;

/** Perp markets: oracle key and, where one exists, a public market used for the index chart. */
export const PERP_META: Record<string, { oracleKey: string; coinbase?: string; coingecko?: string; color: string; digits: number }> = {
  BTC: { oracleKey: "BTC", coinbase: "BTC-USD", color: "#f2a650", digits: 1 },
  ETH: { oracleKey: "ETH", coinbase: "ETH-USD", color: "#9aa7ff", digits: 2 },
  GNOT: { oracleKey: "ugnot", coingecko: "gno-land", color: "#e8dcc4", digits: 5 },
  HLUM: { oracleKey: HLUM_KEY, color: "#c9b2ff", digits: 4 },
};

/** Accounts run by the Emberhall bot server, labelled in the UI so nobody mistakes them for organic users. */
export const BOTS: Record<string, string> = {
  g1znsvg03dcx78vnulm2k7l90fn9jqumkx53nwv7: "ember (bot)",
  g19tw5t78plr6uye4u5szknl60604l2p3n3sul2e: "ash (bot)",
  g1w22atcsda2vevyg8pt4nua8twcldhj852h7q7a: "cinder (bot)",
  g1nqvgn2ap39he2x63kwy9pak5mrud2r876rsmnh: "flint (bot)",
  g1mrsms5g2rjqf5ypkdvftmljn9mn9lxjyey8ec3: "tinder (bot)",
  g180vezrhmxtxnw3h3r6slem3ayv5w9tg4racgt5: "kindle (bot)",
  g1efxw0dvw42ady6e7lhrmr4zwptgpt7a7dmq546: "blaze (bot)",
  g18486twkq40rchtaxdzr4rq97nat92jucn8vf3j: "pyre (bot)",
  g1zek8xqwqwnr47yg9rpe9au63tjq53u3xgqzvxg: "keeper (bot)",
  g1y0keznmxmg65gq2u9p3tj9xsufcspkar6h3hr9: "feeder (bot)",
  g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf: "team",
};

export const NATIVE_KEY = "ugnot";

/** Token realm path for each GRC20 market key (registry key = path + "." + symbol). */
export function tokenRealm(key: string): string | null {
  if (key === NATIVE_KEY) return null;
  const i = key.lastIndexOf(".");
  return i > 0 ? key.slice(0, i) : null;
}

export const FAUCETS = [
  { symbol: "HUSD", path: PATHS.husd, amount: "1,000", note: "Test dollar, always priced at $1." },
  { symbol: "HLUM", path: PATHS.hlum, amount: "100", note: "Volatile test asset; its price moves." },
];

export const REPO_URL = "https://github.com/argenestel/emberhall";
