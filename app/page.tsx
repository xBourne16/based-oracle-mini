/* eslint-disable @typescript-eslint/no-explicit-any */

"use client"; 

import { useOracleWallet } from "./hooks/useOracleWallet";
import { useState, useEffect, useRef, useCallback } from "react";
import OracleDashboard from "./components/OracleDashboard";
import { ethers } from "ethers";
import { oracleDrops } from "./quotes";
import { BUILDER_CODE_DATA_SUFFIX } from "./builderCode";
import "./globals.css";
import {
  useAccount,
  useDisconnect,
  usePublicClient,
  useSendTransaction,
  useSwitchChain,
  useSignMessage,
} from "wagmi";
import { encodeFunctionData, isHash, type Hash } from "viem";
import { IDENTITY_REGISTRY, registeredAgentId, requireSuccess, selectOracleDrop } from "./lib/oracle";
import { proofMessage, type ProofPurpose } from "./lib/walletProof";
import { buildRegistration, DEFAULT_ARCHETYPE, parseAgentId, readPassport, type ArchetypeId, type SoulPassport } from "./lib/agentProfile";
import { useX402Payment } from "@/app/hooks/useX402Payment";
import { useOracleProgress } from "./hooks/useOracleProgress";
import { DAILY_ACTIONS } from "./lib/progress";

export default function Home() {
const [oracleDrop, setOracleDrop] =
  useState<(typeof oracleDrops)[number] | null>(null);
  const [quote, setQuote] = useState("");
  const [isAnimating, setIsAnimating] = useState(false);
const [isSendingGm, setIsSendingGm] = useState(false);
const [gmResult, setGmResult] = useState<{
  status: "success" | "error";
  hash?: string;
} | null>(null);
const [gmCooldown, setGmCooldown] =
  useState(false);
  const [gmTimeLeft, setGmTimeLeft] =
  useState("");

  const shareCardRef = useRef<HTMLDivElement | null>(null);

  const { address, chainId } =
  useAccount();

const { connect: openConnectModal, busy: walletConnecting, error: walletError } = useOracleWallet();

const { disconnect } =
  useDisconnect();
const publicClient = usePublicClient({
  chainId: 8453,
});

const progress = useOracleProgress(address, publicClient);

const { sendTransactionAsync } =
  useSendTransaction();

const { switchChainAsync } =
  useSwitchChain();

  const { pay } = useX402Payment();
  const { signMessageAsync } = useSignMessage();
  const [pendingPayment, setPendingPayment] = useState<Hash | null>(null);
  const [premiumError, setPremiumError] = useState("");
  const paymentLock = useRef(false);
  const [isRecoveringPayment, setIsRecoveringPayment] = useState(false);
  const [recoveryHash, setRecoveryHash] = useState("");
  const [transactionError, setTransactionError] = useState("");
  const confirmTransaction = async (hash: Hash) => {
    if (!publicClient) throw new Error("Base public client is unavailable.");
    let replaced = false;
    const receipt = await publicClient.waitForTransactionReceipt({
      hash, onReplaced: ({ reason }) => { if (reason !== "repriced") replaced = true; },
    });
    if (replaced) throw new Error("The original transaction was cancelled or replaced.");
    return requireSuccess(receipt);
  };
  const activeWallet = useRef(address);
  activeWallet.current = address;

  const authorize = async (purpose: ProofPurpose, payload: unknown) => {
    if (!address) throw new Error("Connect your wallet first.");
    const issuedAt = Date.now();
    const nonce = crypto.randomUUID();
    const signature = await signMessageAsync({ message: proofMessage(purpose, address, issuedAt, nonce, payload) });
    return { address, issuedAt, nonce, signature };
  };
  const [premiumContent, setPremiumContent] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [isCreatingAgent, setIsCreatingAgent] = useState(false);
  const [isSelectingAgent, setIsSelectingAgent] = useState(false);
  const selectionLock = useRef(false);
  const [isAgentForgeOpen, setIsAgentForgeOpen] = useState(false);
  const [agentName, setAgentName] = useState("Oracle Agent");
  const [agentDescription, setAgentDescription] = useState(
    "An onchain oracle agent created on Base."
  );
  const [agentForgeError, setAgentForgeError] = useState("");
  const [archetype, setArchetype] = useState<ArchetypeId>(DEFAULT_ARCHETYPE);
  const [createdAgent, setCreatedAgent] = useState<{
    id: string;
    hash?: `0x${string}`;
  } | null>(null);
  const activeAgent = useRef(createdAgent?.id);
  activeAgent.current = createdAgent?.id;
  const [agentInput, setAgentInput] = useState("");
  const [agentChatError, setAgentChatError] = useState("");
  const [agentMessages, setAgentMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [isAgentReplying, setIsAgentReplying] = useState(false);

    const [baseName, setBaseName] =
  useState<string | null>(null);

  const [txHash, setTxHash] =
    useState<string | null>(null);

 const [greeting, setGreeting] =
  useState("The Great Awakening");

  const [isMuted, setIsMuted] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // DROPDOWN
  const [isDropdownOpen, setIsDropdownOpen] =
    useState(false);
  const closeWalletDetails = useCallback(() => setIsDropdownOpen(false), []);

  const openWalletModal = () => {
    if (address) {
      setIsDropdownOpen((prev) => !prev);
    } else {
      openConnectModal?.();
    }
  };

  // COOLDOWN TIMER
  const [cooldown, setCooldown] =
    useState<number>(0);
  const [checkingCooldown, setCheckingCooldown] = useState(false);

  // DAILY LUCKY NUMBER
  const [luckyNumber, setLuckyNumber] =
    useState<number | null>(null);
    const [shareUrl, setShareUrl] =
  useState("");
  const [siteOrigin, setSiteOrigin] =
  useState("");
  const [streak, setStreak] =
  useState<number>(0);
  const [oracleHistory, setOracleHistory] = useState<
  {
    quote: string;
    luckyNumber: number;
    txHash: string;
    date: string;
  }[]
>([]);

  // CONTRACT ADDRESS
  const CONTRACT_ADDRESS = DAILY_ACTIONS.oracle.contract;
  const DAILY_GM_CONTRACT = DAILY_ACTIONS.gm.contract;

const ERC8004_IDENTITY_REGISTRY = IDENTITY_REGISTRY;

  // ABI
  const abi = [
    "function consult() public",
    "function getRemainingTime(address user) view returns (uint256)",
  ];

  useEffect(() => {
    setSiteOrigin(window.location.origin);

    const hour = new Date().getHours();

    if (hour >= 5 && hour < 12) {
      setGreeting("The Great Awakening");
    } else if (hour >= 12 && hour < 18) {
      setGreeting("The High Noon Cycle");
    } else if (hour >= 18 && hour < 22) {
      setGreeting("The Twilight Shift");
    } else {
      setGreeting("The Midnight Watch");
    }

    const audio = new Audio("/mystic-temple.mp3");
    audio.loop = true;
    audio.volume = 0.15;
    audio.muted = true;
    audioRef.current = audio;

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const toggleSound = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!isMuted) {
      audio.pause();
      audio.muted = true;
      setIsMuted(true);
      return;
    }
    try {
      audio.muted = false;
      await audio.play();
      setIsMuted(false);
    } catch {
      audio.muted = true;
      setIsMuted(true);
    }
  };

  useEffect(() => {
    setQuote("");
    setOracleDrop(null);
    setLuckyNumber(null);
    setShareUrl("");
    setTxHash(null);
    setBaseName(null);
    setCooldown(0);
    setCheckingCooldown(Boolean(address));
    setIsDropdownOpen(false);
    setPremiumContent(null);
    setPendingPayment(null);
    setIsRecoveringPayment(false);
    setRecoveryHash("");
    setPremiumError("");
    setTransactionError("");
    setCreatedAgent(null);
    setAgentForgeError("");
    setIsAgentForgeOpen(false);
    setAgentMessages([]);
    setAgentChatError("");
    setAgentInput("");
    setGmResult(null);
    setGmCooldown(false);
    setGmTimeLeft("");
    if (!address) return;
    const today = new Date().toISOString().split("T")[0];
    try {
      const savedQuote = localStorage.getItem(`oracle_quote_${address}_${today}`);
      const savedLucky = localStorage.getItem(`oracle_lucky_${address}_${today}`);
      const savedShare = localStorage.getItem(`oracle_share_${address}_${today}`);
      const savedTx = localStorage.getItem(`oracle_tx_${address}_${today}`);
      if (savedQuote) {
        setQuote(savedQuote);
        const savedIndex = localStorage.getItem(`oracle_drop_${address}_${today}`);
        const candidate = savedIndex === null ? undefined : oracleDrops[Number(savedIndex)];
        setOracleDrop(candidate?.text === savedQuote ? candidate : oracleDrops.find((drop) => drop.text === savedQuote) || null);
      }
      if (savedLucky && Number.isFinite(Number(savedLucky))) setLuckyNumber(Number(savedLucky));
      if (savedShare?.startsWith("https://twitter.com/intent/tweet?text=")) setShareUrl(savedShare);
      if (savedTx && isHash(savedTx)) setTxHash(savedTx);
      else if (savedQuote) {
        const prior = JSON.parse(localStorage.getItem(`oracle_history_${address}`) || "[]");
        if (Array.isArray(prior)) {
          const matching = prior.find((item) => item?.quote === savedQuote && typeof item.txHash === "string" && isHash(item.txHash));
          if (matching) setTxHash(matching.txHash);
        }
      }
      const pending = localStorage.getItem(`oracle_pending_payment_${address.toLowerCase()}`);
      if (pending && isHash(pending)) setPendingPayment(pending);
      const agent = JSON.parse(localStorage.getItem(`oracle_agent_${address.toLowerCase()}`) || "null");
      if (agent && parseAgentId(agent.id) !== null) {
        const id = parseAgentId(agent.id)!;
        setCreatedAgent({ id, ...(typeof agent.hash === "string" && isHash(agent.hash) ? { hash: agent.hash } : {}) });
      }
    } catch { /* Ignore unavailable or malformed browser storage. */ }
  }, [address]);

useEffect(() => {
  if (!address) {
    setStreak(0);
    setOracleHistory([]);
    return;
  }

  try {
    const savedStreak = Number(localStorage.getItem(`oracle_streak_${address}`) || "0");
    setStreak(Number.isFinite(savedStreak) ? Math.max(0, Math.floor(savedStreak)) : 0);
    const history = JSON.parse(
      localStorage.getItem(
        `oracle_history_${address}`
      ) || "[]"
    );

    setOracleHistory(
      Array.isArray(history) ? history : []
    );
  } catch {
    setStreak(0);
    setOracleHistory([]);
  }
}, [address]);


useEffect(() => {
  if (!address) return;

  let saved: string | null = null;
  try { saved = localStorage.getItem(`daily_gm_${address}`); } catch {}

  if (!saved) {
    setGmCooldown(false);
    setGmTimeLeft("");
    return;
  }

  const updateTimer = () => {
    const diff =
      Date.now() - Number(saved);

    const remaining =
      86400000 - diff;

    if (remaining > 0) {
      setGmCooldown(true);

      const hours = Math.floor(
        remaining / (1000 * 60 * 60)
      );

      const minutes = Math.floor(
        (remaining % (1000 * 60 * 60)) /
          (1000 * 60)
      );

      setGmTimeLeft(
        `${hours}H ${minutes}M`
      );
    } else {
      setGmCooldown(false);
      setGmTimeLeft("");

      try { localStorage.removeItem(`daily_gm_${address}`); } catch {}
    }
  };

  updateTimer();

  const interval = setInterval(
    updateTimer,
    60000
  );

  return () =>
    clearInterval(interval);
}, [address]);

useEffect(() => {
  if (!address) return;

  const fetchBasename = async () => {
    try {
      const provider =
        new ethers.JsonRpcProvider(
          "https://ethereum-rpc.publicnode.com"
        );

      const name =
        await provider.lookupAddress(
          address
        );

      if (name) {
        setBaseName(name);
      } else {
        setBaseName(null);
      }
    } catch (err) {
      console.log(
        "Basename lookup failed"
      );
    }
  };

  fetchBasename();
}, [address]);

  useEffect(() => {
    if (!address) return;

    const fetchCooldown = async () => {
      try {
const provider =
  new ethers.JsonRpcProvider(
    "https://mainnet.base.org"
  );

        const contract =
          new ethers.Contract(
            CONTRACT_ADDRESS,
            abi,
            provider
          );

        const remaining =
          await contract.getRemainingTime(
            address
          );

        if (activeWallet.current === address) {
          setCooldown(Number(remaining) * 1000);
          setCheckingCooldown(false);
        }
      } catch (err) {
        console.error(
          "Cooldown fetch error:",
          err
        );
      }
    };

    fetchCooldown();

    const refreshInterval = setInterval(
      fetchCooldown,
      30000
    );

    const countdownInterval = setInterval(
      () => {
        setCooldown((current) =>
          Math.max(0, current - 1000)
        );
      },
      1000
    );

    return () => {
      clearInterval(refreshInterval);
      clearInterval(countdownInterval);
    };
  }, [address]);

  const generateLuckyNumber = (
    address: string
  ) => {
    const today =
      new Date().toISOString().split("T")[0];

    const combinedSeed =
      address + today;

    const charSum = combinedSeed
      .split("")
      .reduce(
        (acc, char) =>
          acc + char.charCodeAt(0),
        0
      );

    return (charSum % 999) + 1;
  };

  const getStreakBadge = (days: number) => {
  if (days >= 30) return "ORACLE PRIME";
  if (days >= 14) return "ASCENDED";
  if (days >= 7) return "PROPHET";
  if (days >= 3) return "DISCIPLE";
  return "INITIATE";
};

 const disconnectWallet = () => {
  disconnect();

  setTxHash(null);
  setQuote("");
  setCooldown(0);
  setLuckyNumber(null);
  setIsDropdownOpen(false);
};


const downloadShareCard = async () => {
  if (!shareCardRef.current) return;

  const { default: html2canvas } =
    await import("html2canvas");

  const canvas = await html2canvas(
    shareCardRef.current,
    {
      backgroundColor: "#020204",
      scale: 2,
    }
  );

  const image = canvas.toDataURL("image/png");

  const link = document.createElement("a");
  link.href = image;
  link.download = "based-oracle-prophecy.png";
  link.click();
};

  const handleAction = async () => {
    if (isAnimating) return;

    if (!address) {
      openConnectModal?.();
      return;
    }

    if (cooldown > 0 || checkingCooldown) {
      return;
    }

    let confirmed = false;
    try {
      setTransactionError("");
      setIsAnimating(true);
      setQuote("");
      setOracleDrop(null);
      setLuckyNumber(null);

      if (chainId !== 8453) {
        await switchChainAsync({
          chainId: 8453,
        });
      }

      const consultData =
        encodeFunctionData({
          abi: [{
            name: "consult",
            type: "function",
            stateMutability: "nonpayable",
            inputs: [],
            outputs: [],
          }],
          functionName: "consult",
        });

      const hash = await sendTransactionAsync({
        to: CONTRACT_ADDRESS,
        data: `${consultData}${BUILDER_CODE_DATA_SUFFIX.slice(2)}`,
        chainId: 8453,
      });

      // Never reveal or persist a prophecy until Base confirms the consult.
      if (!publicClient) {
        throw new Error("Base public client is unavailable");
      }

      const receipt = await confirmTransaction(hash);
      void progress.recordConfirmed(address, "oracle", receipt);
      if (activeWallet.current !== address) return;
      confirmed = true;
      setTxHash(receipt.transactionHash);
      const prophecyQuote = selectOracleDrop(oracleDrops, address, receipt.transactionHash);
      setQuote(prophecyQuote.text);
      setOracleDrop(prophecyQuote);

      const prophecyNumber =
        generateLuckyNumber(address);

      const tweet = encodeURIComponent(
        `🔮 ORACLE TRANSMISSION 🔮\n\n` +
        `"${prophecyQuote.text}"\n\n` +
        `✦ ${prophecyQuote.category}\n` +
        `✦ ${prophecyQuote.rarity}\n` +
        `✦ ${prophecyQuote.source}\n\n` +
        `✦ Lucky Number: ${prophecyNumber}\n\n` +
        `✦ Oracle TX:\nhttps://basescan.org/tx/${receipt.transactionHash}\n\n` +
        `Consult your fate:\n${siteOrigin}`
      );

      const finalShareUrl =
        `https://twitter.com/intent/tweet?text=${tweet}`;

      setShareUrl(finalShareUrl);

      const today =
        new Date()
          .toISOString()
          .split("T")[0];

      const number = prophecyNumber;
      setLuckyNumber(number);
      localStorage.setItem(`oracle_share_${address}_${today}`, finalShareUrl);
      localStorage.setItem(`oracle_drop_${address}_${today}`, String(oracleDrops.indexOf(prophecyQuote)));
      localStorage.setItem(`oracle_tx_${address}_${today}`, receipt.transactionHash);

      const todayKey =
        new Date().toISOString().split("T")[0];

      const yesterdayKey =
        new Date(Date.now() - 86400000)
          .toISOString()
          .split("T")[0];

      const lastConsult =
        localStorage.getItem(
          `oracle_last_consult_${address}`
        );

      let newStreak = streak;

      if (lastConsult === todayKey) {
        newStreak = streak;
      } else if (lastConsult === yesterdayKey) {
        newStreak = streak + 1;
      } else {
        newStreak = 1;
      }

      localStorage.setItem(
        `oracle_last_consult_${address}`,
        todayKey
      );

      localStorage.setItem(
        `oracle_streak_${address}`,
        newStreak.toString()
      );

      setStreak(newStreak);

      const historyItem = {
        quote: prophecyQuote.text,
        luckyNumber: number,
        txHash: receipt.transactionHash,
        date: new Date().toLocaleDateString(),
      };

      let existingHistory: typeof oracleHistory = [];

      try {
        const savedHistory = JSON.parse(
          localStorage.getItem(
            `oracle_history_${address}`
          ) || "[]"
        );

        existingHistory = Array.isArray(savedHistory)
          ? savedHistory
          : [];
      } catch {
        existingHistory = [];
      }

      const updatedHistory = [
        historyItem,
        ...existingHistory,
      ].slice(0, 10);

      localStorage.setItem(
        `oracle_history_${address}`,
        JSON.stringify(updatedHistory)
      );

      setOracleHistory(updatedHistory);

      localStorage.setItem(
        `oracle_quote_${address}_${today}`,
        prophecyQuote.text
      );

      localStorage.setItem(
        `oracle_lucky_${address}_${today}`,
        number.toString()
      );

      try {
      const remaining =
        await publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: [{
            name: "getRemainingTime",
            type: "function",
            stateMutability: "view",
            inputs: [{
              name: "user",
              type: "address",
            }],
            outputs: [{ type: "uint256" }],
          }],
          functionName: "getRemainingTime",
          args: [address],
        });

      setCooldown(
        Number(remaining) * 1000
      );
      } catch { /* A successful consult remains successful if the next cooldown read fails. */ }
    } catch (error: any) {
      console.error("TX Error:", error);

      if (activeWallet.current === address) {
        if (!confirmed) setTxHash(null);
        setTransactionError(confirmed ? "Transmission confirmed, but this browser could not save all details. Check your transaction before consulting again." : error?.code === 4001 ? "Wallet request cancelled." : "The Oracle could not confirm your transaction. Check your wallet before retrying.");
        if (confirmed) setCheckingCooldown(true);
      }
    } finally {
      setIsAnimating(false);

    }
  };

  const handleDailyGM = async () => {
    if (gmCooldown || isSendingGm) return;
  try {
    if (!address) {
      openConnectModal?.();
      return;
    }

    setIsSendingGm(true);
    setGmResult(null);

    if (chainId !== 8453) {
      await switchChainAsync({
        chainId: 8453,
      });
    }

    const gmData =
      encodeFunctionData({
        abi: [{
          name: "gm",
          type: "function",
          stateMutability: "nonpayable",
          inputs: [],
          outputs: [],
        }],
        functionName: "gm",
      });

    const hash = await sendTransactionAsync({
      to: DAILY_GM_CONTRACT,
      data: `${gmData}${BUILDER_CODE_DATA_SUFFIX.slice(2)}`,
      chainId: 8453,
    });

    if (!publicClient) {
      throw new Error("Base public client is unavailable");
    }

    const receipt = await confirmTransaction(hash);
    void progress.recordConfirmed(address, "gm", receipt);
    if (activeWallet.current !== address) return;
    setGmCooldown(true);
    setGmTimeLeft("24H");

    try {
      localStorage.setItem(`daily_gm_${address}`, Date.now().toString());
    } catch { /* Receipt is still confirmed. */ }
    setGmResult({ status: "success", hash: receipt.transactionHash });
  } catch (error) {
    console.error(error);
    if (activeWallet.current === address) setGmResult({ status: "error" });
  } finally {
    setIsSendingGm(false);
  }
};

  const openAgentForge = () => {
    if (!address) {
      openConnectModal?.();
      return;
    }

    setAgentForgeError("");
    setIsAgentForgeOpen(true);
  };

  const handleCreateAgent = async () => {
    if (isCreatingAgent || isAgentReplying || selectionLock.current) return;
    const name = agentName.trim();
    const description = agentDescription.trim();

    if (name.length < 3) {
      setAgentForgeError("Agent name must contain at least 3 characters.");
      return;
    }

    if (description.length < 12) {
      setAgentForgeError("Describe your agent in at least 12 characters.");
      return;
    }

    if (!address) { openConnectModal?.(); return; }
    try {
      setIsCreatingAgent(true);
      setAgentForgeError("");

      if (chainId !== 8453) {
        await switchChainAsync({ chainId: 8453 });
      }

      const agentURI = buildRegistration(name, description, archetype, `${siteOrigin || "https://mini.basedoracle.space"}/oracle-logo.png`);

      const registerData = encodeFunctionData({
        abi: [{
          name: "register",
          type: "function",
          stateMutability: "nonpayable",
          inputs: [{ name: "agentURI", type: "string" }],
          outputs: [{ name: "agentId", type: "uint256" }],
        }],
        functionName: "register",
        args: [agentURI],
      });

      const hash = await sendTransactionAsync({
        to: ERC8004_IDENTITY_REGISTRY,
        data: `${registerData}${BUILDER_CODE_DATA_SUFFIX.slice(2)}`,
        chainId: 8453,
      });

      if (!publicClient) {
        throw new Error("Base public client is unavailable");
      }

      const receipt = await confirmTransaction(hash);

      const id = registeredAgentId(receipt, address);
      const agent = { id, hash: receipt.transactionHash };
      try { localStorage.setItem(`oracle_agent_${address.toLowerCase()}`, JSON.stringify(agent)); } catch {}
      if (activeWallet.current !== address) return;
      setCreatedAgent(agent);
      setAgentMessages([]);
      setAgentChatError("");
      setIsAgentForgeOpen(false);
    } catch (error) {
      console.error("Agent creation failed:", error);
      if (activeWallet.current === address) setAgentForgeError("The ritual was cancelled or the transaction failed.");
    } finally {
      setIsCreatingAgent(false);
    }
  };

  const lookupPassport = useCallback(async (id: string) => {
    if (!publicClient) throw new Error("Base public client is unavailable.");
    return readPassport(publicClient, IDENTITY_REGISTRY, id);
  }, [publicClient]);

  const usePassportAgent = async (passport: SoulPassport) => {
    if (!address || isCreatingAgent || isAgentReplying || selectionLock.current) throw new Error("Connect your wallet and finish any ongoing agent request.");
    selectionLock.current = true;
    setIsSelectingAgent(true);
    try {
      // Re-read before adoption: a previously displayed snapshot may be stale.
      const current = await lookupPassport(passport.agentId);
      if (activeWallet.current !== address || current.owner !== address.toLowerCase()) throw new Error("This wallet is not the current owner.");
      const agent = { id: current.agentId, ...(createdAgent?.id === current.agentId && createdAgent.hash ? { hash: createdAgent.hash } : {}) };
      try { localStorage.setItem(`oracle_agent_${address.toLowerCase()}`, JSON.stringify(agent)); } catch {}
      setCreatedAgent(agent);
      setAgentMessages([]);
      setAgentChatError("");
      setAgentInput("");
      setAgentForgeError("");
      setIsAgentForgeOpen(false);
    } finally {
      selectionLock.current = false;
      setIsSelectingAgent(false);
    }
  };

  const handleAgentMessage = async () => {
    const content = agentInput.trim();
    if (!createdAgent || !content || !address || isAgentReplying || isCreatingAgent || selectionLock.current) return;
    const sentAgentId = createdAgent.id;

    const nextMessages = [
      ...agentMessages,
      { role: "user" as const, content },
    ];

    setAgentChatError("");
    setAgentMessages(nextMessages);
    setAgentInput("");
    setIsAgentReplying(true);

    try {
      const payload = {
        agentId: createdAgent.id,
        messages: nextMessages.slice(-10).map(({ role, content }) => ({ role, content: content.slice(0, 1200) })),
      };
      const availability = await fetch("/api/agent/chat", { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!availability.ok) throw new Error("AI conversation is currently unavailable. No wallet signature was requested.");
      if (activeWallet.current !== address || activeAgent.current !== sentAgentId) return;
      let proof: Awaited<ReturnType<typeof authorize>>;
      try { proof = await authorize("agent-chat", payload); }
      catch { throw new Error("Wallet authorization was cancelled or could not complete. Please retry."); }
      const response = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, proof }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof data?.error === "string" ? data.error.slice(0, 180) : "Agent request failed. Please retry.";
        const code = typeof data?.code === "string" && /^[A-Z_]{2,32}$/.test(data.code) ? ` (${data.code})` : "";
        throw new Error(message + code);
      }
      if (typeof data?.reply !== "string" || !data.reply.trim()) throw new Error("The AI returned no answer. Please retry.");
      if (activeWallet.current !== address || activeAgent.current !== sentAgentId) return;

      setAgentMessages((current) => [
        ...current,
        { role: "assistant", content: data.reply },
      ]);
    } catch (error) {
      if (activeWallet.current !== address || activeAgent.current !== sentAgentId) return;
      setAgentMessages(agentMessages);
      setAgentInput(content);
      setAgentChatError(error instanceof Error ? error.message.slice(0, 224) : "The oracle connection is unavailable. Try again shortly.");
    } finally {
      setIsAgentReplying(false);
    }
  };

  const handlePremiumOracle = async () => {
    if (paymentLock.current) return;
    if (!address) { openConnectModal?.(); return; }
    const key = `oracle_pending_payment_${address.toLowerCase()}`;
    paymentLock.current = true;
    try {
      setIsPaying(true);
      setPremiumError("");
      const existing = localStorage.getItem(key);
      let hash = pendingPayment || (existing && isHash(existing) ? existing : null);
      if (!hash && isRecoveringPayment) {
        const previousHash = recoveryHash.trim();
        if (!isHash(previousHash)) throw new Error("Enter a valid Base transaction hash.");
        hash = previousHash;
        localStorage.setItem(key, hash);
        setPendingPayment(hash);
      }
      if (chainId !== 8453) await switchChainAsync({ chainId: 8453 });
      if (!hash) {
        // Do not send money unless recovery storage and the verification service work.
        const health = await fetch("/api/premium-oracle", { cache: "no-store" });
        if (!health.ok) throw new Error("Premium verification unavailable. No payment was sent.");
        localStorage.setItem(key, "");
        hash = await pay();
        // Keep the hash in memory first; storage failure must not cause another payment.
        if (activeWallet.current === address) setPendingPayment(hash);
        try { localStorage.setItem(key, hash); }
        catch { throw new Error(`Payment submitted. Save this transaction hash: ${hash}`); }
        if (activeWallet.current !== address) return;
      }
      if (!publicClient) throw new Error("Base is unavailable. Retry your existing claim.");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        localStorage.removeItem(key);
        if (activeWallet.current === address) setPendingPayment(null);
        throw new Error("The payment reverted; no premium USDC transfer was confirmed.");
      }
      if (receipt.transactionHash !== hash) {
        hash = receipt.transactionHash;
        localStorage.setItem(key, hash);
        if (activeWallet.current === address) setPendingPayment(hash);
      }
      if (activeWallet.current !== address) return;
      const payload = { hash: hash.toLowerCase() };
      const proof = await authorize("premium-claim", payload);
      const res = await fetch("/api/premium-oracle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, proof }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.code === "PAYMENT_INVALID" || data.code === "PAYMENT_FAILED") {
          localStorage.removeItem(key);
          if (activeWallet.current === address) setPendingPayment(null);
        }
        throw new Error(data.error || "Unable to verify existing payment.");
      }
      localStorage.removeItem(key);
      if (activeWallet.current !== address) return;
      setPendingPayment(null);
      setIsRecoveringPayment(false);
      setRecoveryHash("");
      setPremiumContent(data.message);
    } catch (err) {
      if (activeWallet.current === address) setPremiumError(err instanceof Error ? err.message.slice(0, 180) : "Unable to verify payment. Check your wallet before retrying.");
    } finally {
      paymentLock.current = false;
      setIsPaying(false);
    }
  };

  const formatCooldown = (
    ms: number
  ) => {
    const hours = Math.floor(
      ms / (1000 * 60 * 60)
    );

    const minutes = Math.floor(
      (ms % (1000 * 60 * 60)) /
        (1000 * 60)
    );

    const seconds = Math.floor(
      (ms % (1000 * 60)) / 1000
    );

    return `${hours
      .toString()
      .padStart(2, "0")}H ${minutes
      .toString()
      .padStart(2, "0")}M ${seconds
      .toString()
      .padStart(2, "0")}S`;
  };

  return <OracleDashboard
    wallet={{ address, basename: baseName, chainId, busy: walletConnecting, error: walletError, open: isDropdownOpen, onOpen: openWalletModal, onClose: closeWalletDetails, onDisconnect: disconnectWallet }}
    oracle={{
      greeting, quote, drop: oracleDrop, lucky: luckyNumber,
      transaction: txHash, shareUrl, streak, rank: getStreakBadge(streak),
      cooldown: cooldown > 0 ? formatCooldown(cooldown) : null,
      checking: Boolean(address && checkingCooldown), busy: isAnimating, error: transactionError,
      onConsult: handleAction, onDownload: downloadShareCard, cardRef: shareCardRef,
    }}
    gm={{ cooldown: gmCooldown, timeLeft: gmTimeLeft, busy: isSendingGm, result: gmResult, onSend: handleDailyGM, onDismiss: () => setGmResult(null) }}
    premium={{
      busy: isPaying, error: premiumError, content: premiumContent, pending: pendingPayment,
      recovering: isRecoveringPayment, recoveryHash, onHash: setRecoveryHash, onClaim: handlePremiumOracle,
      onRecovery: () => { setIsRecoveringPayment((open) => !open); setRecoveryHash(""); setPremiumError(""); },
    }}
    agent={{
      created: createdAgent, name: agentName, description: agentDescription, archetype, onArchetype: setArchetype, busy: isCreatingAgent || isSelectingAgent, error: agentForgeError,
      formOpen: isAgentForgeOpen, messages: agentMessages, input: agentInput, replying: isAgentReplying, chatError: agentChatError,
      onOpen: openAgentForge, onClose: () => { setIsAgentForgeOpen(false); setAgentForgeError(""); },
      onName: setAgentName, onDescription: setAgentDescription, onCreate: handleCreateAgent,
      onInput: setAgentInput, onSend: handleAgentMessage,
    }}
    passport={{ lookup: lookupPassport, onUseAgent: usePassportAgent }}
    journey={{ summary: progress.summary, today: progress.today, storage: progress.storage, notice: progress.notice, onRecover: progress.recover }}
    history={oracleHistory}
    sound={{ muted: isMuted, onToggle: toggleSound }}
  />;
}
