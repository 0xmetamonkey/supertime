'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Pause,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';
import Header from '../components/Header';
import Footer from '../components/Footer';
import {
  TIME_DEFAULT_ITERATIONS,
  TIME_EPOCH_SECONDS,
  TIME_GENESIS_PREV_HASH,
  TIME_NODE_VERSION,
  TIME_REWARD_PER_EPOCH,
  TimeEpochPayload,
  TimeNetworkStats,
  TimeNodeSummary,
  computeEpochHash,
  computeSeedHash,
  computeWorkProof,
  deriveNodeId,
  formatEpochSignPayload,
  normalizeBeneficiary,
} from '../lib/protocol/timeNodeSpec';

const STORAGE_KEY = 'supertime_time_node_key_v1';
const STORAGE_BENEFICIARY = 'supertime_time_node_beneficiary_v1';

interface LocalLogEntry {
  id: string;
  at: string;
  message: string;
  tone: 'neutral' | 'mint' | 'warn';
}

function shortHash(value: string, head = 10, tail = 6): string {
  if (!value) return '—';
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function formatClockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function TimeNodeClient() {
  const [privateKey, setPrivateKey] = useState<Hex | null>(null);
  const [address, setAddress] = useState<string>('');
  const [nodeId, setNodeId] = useState<string>('');
  const [beneficiaryInput, setBeneficiaryInput] = useState<string>('');
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [isSealing, setIsSealing] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [relayOrigin, setRelayOrigin] = useState('https://supertime.wtf');

  const [nodeSummary, setNodeSummary] = useState<TimeNodeSummary | null>(null);
  const [network, setNetwork] = useState<TimeNetworkStats | null>(null);
  const [logs, setLogs] = useState<LocalLogEntry[]>([]);

  const epochStartedAtRef = useRef<number | null>(null);
  const sealingRef = useRef(false);
  const tipRef = useRef<{ height: number; lastEpochHash: string }>({
    height: 0,
    lastEpochHash: TIME_GENESIS_PREV_HASH,
  });

  const appendLog = useCallback((message: string, tone: LocalLogEntry['tone'] = 'neutral') => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: formatClockTime(Date.now()),
        message,
        tone,
      },
      ...prev.slice(0, 39),
    ]);
  }, []);

  // Load or provision local non-custodial keypair
  useEffect(() => {
    setRelayOrigin(window.location.origin);
    try {
      let stored = localStorage.getItem(STORAGE_KEY) as Hex | null;
      if (!stored || !/^0x[a-fA-F0-9]{64}$/.test(stored)) {
        stored = generatePrivateKey();
        localStorage.setItem(STORAGE_KEY, stored);
      }
      const account = privateKeyToAccount(stored);
      const derivedId = deriveNodeId(account.address);
      setPrivateKey(stored);
      setAddress(account.address);
      setNodeId(derivedId);

      const savedBen = localStorage.getItem(STORAGE_BENEFICIARY) || '';
      if (savedBen) setBeneficiaryInput(savedBen);
    } catch {
      appendLog('Unable to access localStorage for node key.', 'warn');
    }
  }, [appendLog]);

  const refreshState = useCallback(
    async (targetNodeId?: string) => {
      const activeId = targetNodeId ?? nodeId;
      if (!activeId) return;
      try {
        const res = await fetch(`/api/st/node?nodeId=${encodeURIComponent(activeId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          node: TimeNodeSummary | null;
          network: TimeNetworkStats;
        };
        if (data.network) setNetwork(data.network);
        if (data.node) {
          setNodeSummary(data.node);
          tipRef.current = {
            height: data.node.height,
            lastEpochHash: data.node.lastEpochHash,
          };
        }
      } catch {
        // Offline or unreachable relay; quiet ignore
      }
    },
    [nodeId]
  );

  useEffect(() => {
    if (nodeId) {
      void refreshState(nodeId);
    }
  }, [nodeId, refreshState]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSaveBeneficiary = (value: string) => {
    setBeneficiaryInput(value);
    try {
      localStorage.setItem(STORAGE_BENEFICIARY, value);
    } catch {
      // ignore
    }
  };

  const handleRotateKey = () => {
    if (isRunning) return;
    const fresh = generatePrivateKey();
    const account = privateKeyToAccount(fresh);
    const derivedId = deriveNodeId(account.address);
    localStorage.setItem(STORAGE_KEY, fresh);
    setPrivateKey(fresh);
    setAddress(account.address);
    setNodeId(derivedId);
    setNodeSummary(null);
    tipRef.current = { height: 0, lastEpochHash: TIME_GENESIS_PREV_HASH };
    appendLog(`Rotated local node identity -> ${derivedId}`, 'neutral');
    void refreshState(derivedId);
  };

  const sealAndSubmitEpoch = useCallback(
    async (startedAt: number) => {
      if (!privateKey || !address || !nodeId || sealingRef.current) return;
      sealingRef.current = true;
      setIsSealing(true);

      try {
        const mintedAt = Date.now();
        const normalizedBen = normalizeBeneficiary(beneficiaryInput);
        const index = tipRef.current.height;
        const prevHash = tipRef.current.lastEpochHash;

        const seedHash = computeSeedHash({
          version: TIME_NODE_VERSION,
          nodeId,
          index,
          prevHash,
          startedAt,
          beneficiary: normalizedBen,
        });
        const workProof = computeWorkProof(seedHash, TIME_DEFAULT_ITERATIONS);

        const unsigned = {
          version: TIME_NODE_VERSION,
          nodeId,
          publicKey: address,
          sigType: 'eip191' as const,
          beneficiary: normalizedBen,
          index,
          prevHash,
          startedAt,
          mintedAt,
          iterations: TIME_DEFAULT_ITERATIONS,
          seedHash,
          workProof,
          reward: TIME_REWARD_PER_EPOCH,
        };

        const epochHash = computeEpochHash(unsigned);
        const account = privateKeyToAccount(privateKey);
        const signature = await account.signMessage({
          message: formatEpochSignPayload(epochHash),
        });

        const epoch: TimeEpochPayload = {
          ...unsigned,
          epochHash,
          signature,
        };

        const res = await fetch('/api/st/node', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'mint', epoch }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          node?: TimeNodeSummary;
          error?: string;
        };

        if (!res.ok || !data.success || !data.node) {
          appendLog(`Epoch #${index} rejected: ${data.error || res.status}`, 'warn');
          await refreshState();
          return;
        }

        setNodeSummary(data.node);
        tipRef.current = {
          height: data.node.height,
          lastEpochHash: data.node.lastEpochHash,
        };
        appendLog(
          `Minted +${TIME_REWARD_PER_EPOCH} $TIME · epoch #${epoch.index} · ${shortHash(epoch.epochHash, 8, 4)}`,
          'mint'
        );
        void refreshState();
      } catch (err) {
        appendLog(
          `Epoch error: ${err instanceof Error ? err.message : 'unknown failure'}`,
          'warn'
        );
      } finally {
        sealingRef.current = false;
        setIsSealing(false);
        epochStartedAtRef.current = Date.now();
        setElapsedMs(0);
      }
    },
    [address, appendLog, beneficiaryInput, nodeId, privateKey, refreshState]
  );

  // Send heartbeat when node starts
  const toggleNode = async () => {
    if (isRunning) {
      setIsRunning(false);
      epochStartedAtRef.current = null;
      setElapsedMs(0);
      appendLog('Node paused.', 'neutral');
      return;
    }

    if (!address) return;
    setIsRunning(true);
    epochStartedAtRef.current = Date.now();
    setElapsedMs(0);
    appendLog(`Node online (${nodeId}). Accumulating ${TIME_EPOCH_SECONDS}s epoch…`, 'neutral');

    try {
      const normalizedBen = normalizeBeneficiary(beneficiaryInput);
      const res = await fetch('/api/st/node', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'heartbeat',
          publicKey: address,
          sigType: 'eip191',
          beneficiary: normalizedBen,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { node?: TimeNodeSummary };
        if (data.node) {
          setNodeSummary(data.node);
          tipRef.current = {
            height: data.node.height,
            lastEpochHash: data.node.lastEpochHash,
          };
        }
      }
    } catch {
      // Quietly continue even if heartbeat lags
    }
  };

  // Epoch ticker loop
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      const started = epochStartedAtRef.current;
      if (!started || sealingRef.current) return;
      const nowElapsed = Date.now() - started;
      setElapsedMs(Math.min(nowElapsed, TIME_EPOCH_SECONDS * 1000));
      if (nowElapsed >= TIME_EPOCH_SECONDS * 1000) {
        void sealAndSubmitEpoch(started);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isRunning, sealAndSubmitEpoch]);

  const progressPct = Math.min(100, (elapsedMs / (TIME_EPOCH_SECONDS * 1000)) * 100);
  const secondsLeft = Math.max(0, Math.ceil((TIME_EPOCH_SECONDS * 1000 - elapsedMs) / 1000));
  const normalizedBen = normalizeBeneficiary(beneficiaryInput);
  const cliCommand = normalizedBen
    ? `node node/time-node.mjs --beneficiary ${normalizedBen} --relay ${relayOrigin}`
    : `node node/time-node.mjs --relay ${relayOrigin}`;

  return (
    <div className="min-h-screen bg-neutral-950 text-white font-sans selection:bg-amber-500 selection:text-black antialiased">
      <Header />

      <main className="max-w-3xl mx-auto px-6 py-12 md:py-16 space-y-10">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/protocol"
            className="flex items-center gap-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Protocol</span>
          </Link>
          <span className="text-[11px] font-mono text-neutral-500">
            unlisted · st_time_node_v{TIME_NODE_VERSION}
          </span>
        </div>

        <section className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[11px] font-mono text-neutral-400">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-600'
              }`}
            />
            <span>{isRunning ? 'minting live' : 'idle'}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            Quiet $TIME Node
          </h1>
          <p className="text-sm text-neutral-400 leading-relaxed max-w-xl">
            Anyone can run a node. Keep this tab open — or run the standalone CLI daemon — to
            seal 60-second Proof-of-Time hash-chain epochs and mint{' '}
            <span className="text-white font-mono">1 $TIME</span> per minute.
          </p>
        </section>

        {/* Node Control & Epoch Progress */}
        <section className="p-6 rounded-2xl bg-neutral-900/50 border border-neutral-800 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                This Node Balance
              </div>
              <div className="text-3xl font-semibold font-mono text-white mt-1">
                {nodeSummary?.mintedTime ?? 0}{' '}
                <span className="text-base font-normal text-amber-400">$TIME</span>
              </div>
              <div className="text-xs font-mono text-neutral-500 mt-1">
                height {nodeSummary?.height ?? 0} · tip{' '}
                {shortHash(nodeSummary?.lastEpochHash ?? TIME_GENESIS_PREV_HASH, 8, 6)}
              </div>
            </div>

            <button
              onClick={toggleNode}
              disabled={!address || isSealing}
              className={`px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 ${
                isRunning
                  ? 'bg-neutral-800 text-neutral-200 border border-neutral-700 hover:bg-neutral-700'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause Node</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Minting</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-neutral-500" />
                {isSealing
                  ? 'Computing 5,000-step hash proof & signing…'
                  : isRunning
                    ? `Epoch #${tipRef.current.height} · ${secondsLeft}s remaining`
                    : `Ready · ${TIME_EPOCH_SECONDS}s epoch = ${TIME_REWARD_PER_EPOCH} $TIME`}
              </span>
              <span>{Math.round(progressPct)}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-neutral-950 border border-neutral-800 overflow-hidden">
              <div
                className="h-full bg-amber-400/90 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Beneficiary & Self-Custody Key */}
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-800/80">
            <div className="space-y-1.5">
              <label
                htmlFor="beneficiary-input"
                className="block text-[11px] font-mono text-neutral-400"
              >
                Beneficiary (.st handle or 0x address, optional)
              </label>
              <input
                id="beneficiary-input"
                type="text"
                value={beneficiaryInput}
                onChange={(e) => handleSaveBeneficiary(e.target.value)}
                placeholder="aman.st or 0x..."
                className="w-full px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none focus:border-neutral-600"
              />
              {beneficiaryInput.trim() && !normalizedBen && (
                <p className="text-[11px] font-mono text-rose-400">
                  Use a valid handle.st or 0x address.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                <span>Local Node Identity</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="hover:text-white transition-colors"
                    title={showKey ? 'Hide private key' : 'Reveal private key'}
                  >
                    {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateKey}
                    disabled={isRunning}
                    className="hover:text-white transition-colors disabled:opacity-40"
                    title="Generate new local keypair"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="px-3 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-mono text-neutral-300 flex items-center justify-between gap-2">
                <span className="truncate">{nodeId || 'provisioning…'}</span>
                {nodeId && (
                  <button
                    type="button"
                    onClick={() => handleCopy('nodeId', nodeId)}
                    className="text-neutral-400 hover:text-white shrink-0"
                  >
                    {copiedKey === 'nodeId' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
              {showKey && privateKey && (
                <div className="px-3 py-2 rounded-lg bg-neutral-950 border border-amber-500/30 text-[10px] font-mono text-amber-300 break-all select-all">
                  {privateKey}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* CLI Daemon Instructions */}
        <section className="p-5 rounded-2xl bg-neutral-900/40 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono text-neutral-300">
              <Terminal className="w-4 h-4 text-neutral-400" />
              <span>Run Headless CLI Node (Zero Dependencies)</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('cli', cliCommand)}
              className="text-[11px] font-mono text-neutral-400 hover:text-white flex items-center gap-1"
            >
              {copiedKey === 'cli' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-neutral-950 border border-neutral-800/80 text-[11px] font-mono text-neutral-300 overflow-x-auto">
            {cliCommand}
          </pre>
        </section>

        {/* Quiet Network Telemetry & Local Log */}
        <section className="grid md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-neutral-900/40 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Network Ledger
              </span>
              <button
                type="button"
                onClick={() => void refreshState()}
                className="text-neutral-500 hover:text-white transition-colors"
                title="Refresh"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80">
                <div className="text-sm font-mono font-semibold text-white">
                  {network?.totalMintedTime ?? 0}
                </div>
                <div className="text-[10px] font-mono text-neutral-500 mt-0.5">$TIME</div>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80">
                <div className="text-sm font-mono font-semibold text-white">
                  {network?.activeNodes ?? 0}
                </div>
                <div className="text-[10px] font-mono text-neutral-500 mt-0.5">Active</div>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80">
                <div className="text-sm font-mono font-semibold text-white">
                  {network?.totalNodes ?? 0}
                </div>
                <div className="text-[10px] font-mono text-neutral-500 mt-0.5">Nodes</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                Recent Epochs
              </div>
              {network && network.recentEpochs.length > 0 ? (
                <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {network.recentEpochs.slice(0, 8).map((ep) => (
                    <li
                      key={`${ep.nodeId}-${ep.index}`}
                      className="flex items-center justify-between text-[11px] font-mono text-neutral-400 px-2.5 py-1.5 rounded-lg bg-neutral-950/80 border border-neutral-800/60"
                    >
                      <span className="truncate">
                        {ep.beneficiary || shortHash(ep.nodeId, 11, 4)} · #{ep.index}
                      </span>
                      <span className="text-amber-400 shrink-0">+{ep.reward}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-[11px] font-mono text-neutral-600 py-3">
                  No epochs anchored yet. Be the first node online.
                </div>
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-neutral-900/40 border border-neutral-800 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-neutral-500">
              Local Node Log
            </div>
            {logs.length > 0 ? (
              <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {logs.map((entry) => (
                  <li
                    key={entry.id}
                    className={`text-[11px] font-mono leading-relaxed ${
                      entry.tone === 'mint'
                        ? 'text-emerald-400'
                        : entry.tone === 'warn'
                          ? 'text-rose-400'
                          : 'text-neutral-400'
                    }`}
                  >
                    <span className="text-neutral-600 mr-2">{entry.at}</span>
                    <span>{entry.message}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-[11px] font-mono text-neutral-600 py-3">
                Press Start Minting to begin accumulating your first epoch.
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
