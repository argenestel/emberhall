export const NS = "g1rjw4nel8mu4x90nxe5prl78x04q64vs2ukfmmf";

const env = import.meta.env;

export const CHAIN = {
  chainId: env.VITE_CHAIN_ID || "onyx-1",
  chainName: env.VITE_CHAIN_NAME || "gno.land Onyx testnet",
  rpcUrl: env.VITE_RPC || "https://rpc.onyx.testnets.gno.land:443",
  gnoweb: env.VITE_GNOWEB || "https://onyx.testnets.gno.land",
  explorer: "https://gnoscan.io",
  faucet: "https://faucet.gno.land",
};

export const PATHS = {
  pool: `gno.land/r/${NS}/hearth/pool`,
  oracle: `gno.land/r/${NS}/hearth/oracle`,
  husd: `gno.land/r/${NS}/hearth/husd`,
  hlum: `gno.land/r/${NS}/hearth/hlum`,
  lendmath: `gno.land/p/${NS}/lendmath`,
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

export const REPO_URL = "https://github.com/argenestel/hearth";
