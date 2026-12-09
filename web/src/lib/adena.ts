import { CHAIN } from "../config";

// Minimal typing of the Adena injected provider.
interface AdenaResponse<T = any> {
  status: "success" | "failure";
  code?: number;
  type?: string;
  message?: string;
  data: T;
}

interface Adena {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<{ address: string; chainId: string; status: string }>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse>;
  AddNetwork(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse>;
  DoContract(tx: {
    messages: { type: string; value: Record<string, unknown> }[];
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }): Promise<AdenaResponse<{ hash: string }>>;
  On?(event: string, cb: (v: any) => void): void;
}

declare global {
  interface Window {
    adena?: Adena;
  }
}

export function hasAdena(): boolean {
  return typeof window !== "undefined" && !!window.adena;
}

export async function connect(): Promise<string> {
  const a = window.adena;
  if (!a) throw new Error("Adena wallet not found. Install it from adena.app.");
  await a.AddEstablish("Emberhall");
  let acc = await a.GetAccount();
  if (acc.status !== "success") throw new Error(acc.message || "Could not read Adena account");
  if (acc.data.chainId !== CHAIN.chainId) {
    const sw = await a.SwitchNetwork(CHAIN.chainId);
    if (sw.status !== "success") {
      await a.AddNetwork({ chainId: CHAIN.chainId, chainName: CHAIN.chainName, rpcUrl: CHAIN.rpcUrl });
      await a.SwitchNetwork(CHAIN.chainId);
    }
    acc = await a.GetAccount();
  }
  return acc.data.address;
}

export async function currentAddress(): Promise<string | null> {
  const a = window.adena;
  if (!a) return null;
  try {
    const acc = await a.GetAccount();
    return acc.status === "success" ? acc.data.address : null;
  } catch {
    return null;
  }
}

export interface Call {
  pkgPath: string;
  func: string;
  args?: string[];
  send?: string; // e.g. "1000000ugnot"
}

/** Signs and broadcasts one or more realm calls in a single transaction. */
export async function call(caller: string, calls: Call[], gasWanted = 30_000_000): Promise<string> {
  const a = window.adena;
  if (!a) throw new Error("Adena wallet not found");
  const res = await a.DoContract({
    messages: calls.map((c) => ({
      type: "/vm.m_call",
      value: {
        caller,
        send: c.send ?? "",
        pkg_path: c.pkgPath,
        func: c.func,
        args: c.args ?? [],
      },
    })),
    // fee must be >= 1ugnot per 1000 gas
    gasFee: Math.ceil(gasWanted / 1000),
    gasWanted,
    memo: "emberhall",
  });
  if (res.status !== "success") {
    throw new Error(cleanError(res.message || res.type || "Transaction failed"));
  }
  return res.data?.hash ?? "";
}

function cleanError(msg: string): string {
  // surface the realm's panic message when Adena includes the VM log
  const m = msg.match(/panic: ([^\n]+)/) || msg.match(/Exception:\s*\n?\s*([^\n]+)/);
  return m ? m[1] : msg.split("\n")[0];
}
