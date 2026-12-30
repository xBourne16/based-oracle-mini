"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useConnect } from "wagmi";
import { initializeMiniApp } from "../lib/miniAppLifecycle";

let hostPromise: Promise<boolean> | undefined;
function miniAppHost() {
  return hostPromise ??= import("@farcaster/miniapp-sdk")
    .then(({ sdk }) => initializeMiniApp(sdk))
    .catch(() => false);
}

export function useOracleWallet() {
  const { openConnectModal } = useConnectModal();
  const { connectAsync, connectors } = useConnect();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  useEffect(() => { void miniAppHost(); }, []);

  const connect = useCallback(async () => {
    if (lock.current) return;
    lock.current = true;
    setError("");
    setBusy(true);
    try {
      if (await miniAppHost()) {
        const connector = connectors.find((item) => item.id === "farcaster");
        if (!connector) throw new Error("Farcaster wallet unavailable");
        await connectAsync({ connector, chainId: 8453 });
      } else {
        openConnectModal?.();
      }
    } catch {
      setError("Wallet connection was cancelled or unavailable. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, [connectAsync, connectors, openConnectModal]);

  return { connect, busy, error };
}
