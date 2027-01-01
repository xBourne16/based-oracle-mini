"use client";

import "@rainbow-me/rainbowkit/styles.css";

import {
  RainbowKitProvider,
  darkTheme,
  connectorsForWallets,
} from "@rainbow-me/rainbowkit";

import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import {
  WagmiProvider,
  createConfig,
  createStorage,
  cookieStorage,
  http,
} from "wagmi";
import { base } from "wagmi/chains";
import { base as baseWallet, injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { useState } from "react";
import { farcasterMiniApp } from "@farcaster/miniapp-wagmi-connector";
import { sdk } from "@farcaster/miniapp-sdk";

// Do not query the Farcaster wallet on ordinary browser reconnects.
const hostConnector: ReturnType<typeof farcasterMiniApp> = (options) => {
  const connector = farcasterMiniApp()(options);
  return { ...connector, async isAuthorized() {
    try { return (await sdk.isInMiniApp()) && await connector.isAuthorized.call(this); }
    catch { return false; }
  } };
};

const config = createConfig({
  chains: [base],
  // Raw Wagmi connectors lack RainbowKit display metadata. These two
  // wallets do not use WalletConnect; a project ID is not required for them.
  connectors: [...connectorsForWallets(
    [{ groupName: "Available wallets", wallets: [baseWallet, injectedWallet] }],
    {
      appName: "Based Oracle",
      appUrl: "https://mini.basedoracle.space",
      appIcon: "https://mini.basedoracle.space/oracle-logo.png",
      projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "",
    }
  ), hostConnector],
  storage: createStorage({
    storage: cookieStorage,
  }),
  ssr: true,
  transports: {
    [base.id]: http(),
  },
});

export function RootProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () => new QueryClient()
  );

  return (
    <WagmiProvider config={config}>
      <QueryClientProvider
        client={queryClient}
      >
        <RainbowKitProvider
          theme={darkTheme()}
          modalSize="wide"
        >
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
