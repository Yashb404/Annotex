"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getSession } from "next-auth/react";

import { useAuth } from "@/components/providers/auth-provider";
import { API_BASE_URL } from "@/lib/constants";

type PendingPayout = {
  payouts: Array<{
    id: string;
    amountSOL: number;
    status: string;
    dataset?: {
      id: string;
      name: string;
    };
    createdAt?: string;
  }>;
  totalPendingSOL: number;
  totalPendingCount: number;
};

type Transaction = {
  id: string;
  amount: number;
  status: string;
  transactionHash?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  metadata?: {
    type?: string;
    reference?: string;
    paymentUrl?: string;
    network?: string;
    claimStatus?: string;
    claimExpiresAt?: string;
    payoutIds?: string[];
  } | null;
};

type PaymentRequest = {
  transactionId: string;
  paymentUrl: string;
  qrCode: string;
  reference: string;
  recipient: string;
  amountSOL: number;
  payoutCount?: number;
  network: string;
  claimStatus?: string;
  claimExpiresAt?: string;
};

type ConfirmResult = {
  status: string;
  reason?: string;
  signature?: string;
  errorMessage?: string;
};

const POLL_DELAYS_MS = [2000, 4000, 7000, 10000];

function getClaimTone(status?: string) {
  switch (status) {
    case "confirmed":
      return "text-green-700";
    case "failed":
    case "expired":
      return "text-red-700";
    default:
      return "text-amber-700";
  }
}

function getClaimLabel(status?: string, reason?: string) {
  if (status === "confirmed") return "Confirmed";
  if (status === "failed") return "Failed";
  if (status === "expired") return "Expired";
  if (reason === "awaiting_confirmation") return "Awaiting confirmation";
  return "Awaiting payment";
}

export default function EarningsPage() {
  const { user, accessToken } = useAuth();
  const [pending, setPending] = useState<PendingPayout | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [claimRequest, setClaimRequest] = useState<PaymentRequest | null>(null);
  const [walletAddress, setWalletAddress] = useState(user?.walletAddress ?? "");
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState("");
  const [claimReason, setClaimReason] = useState<string | undefined>(undefined);
  const [pollAttempt, setPollAttempt] = useState(0);

  const renderLoadingLabel = (label: string) => (
    <span className="inline-flex items-center gap-2">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </span>
  );

  const request = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const session = await getSession();
    const token = session?.accessToken ?? accessToken;

    if (!token) {
      throw new Error("Missing session token. Please sign in again.");
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {}),
      },
    });

    const payload = (await response.json()) as { success: boolean; message: string; data?: T };
    if (!response.ok || !payload.success || payload.data === undefined) {
      throw new Error(payload.message || "Request failed");
    }

    return payload.data;
  };

  const loadData = async (clearFeedback: boolean = true) => {
    if (user?.role !== "contributor") {
      return;
    }

    setLoading(true);
    if (clearFeedback) {
      setFeedback("");
    }
    try {
      const [pendingData, txData] = await Promise.all([
        request<PendingPayout>("/payouts/pending"),
        request<{ transactions: Transaction[]; pagination: { total: number } }>("/blockchain/transactions?limit=20"),
      ]);

      setPending(pendingData);
      setTransactions(txData.transactions ?? []);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to load earnings");
      setPending(null);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  const claimBatchPayout = async () => {
    setActionLoading((prev) => ({ ...prev, claimBatchPayout: true }));
    setLoading(true);
    setFeedback("");
    setClaimReason(undefined);

    try {
      const data = await request<PaymentRequest>("/payouts/claim", {
        method: "POST",
        body: JSON.stringify({}),
      });

      setClaimRequest(data);
      setPollAttempt(0);
      setFeedback("Claim ready. Complete the Solana payment from your wallet, then we’ll keep checking for confirmation.");
      await loadData(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create batch claim";
      if (/wallet/i.test(message)) {
        setFeedback("Connect your Solana wallet first, then create the payout claim again.");
      } else if (/No pending contributor earnings/i.test(message)) {
        setFeedback("You do not have claimable earnings yet. Once more accepted labels are converted into payouts, they will appear here.");
      } else {
        setFeedback(message);
      }
    } finally {
      setActionLoading((prev) => ({ ...prev, claimBatchPayout: false }));
      setLoading(false);
    }
  };

  const checkClaimStatus = async (options?: { silentPending?: boolean }) => {
    if (!claimRequest?.transactionId) {
      return;
    }

    if (!options?.silentPending) {
      setActionLoading((prev) => ({ ...prev, checkClaimStatus: true }));
    }
    setLoading(true);
    if (!options?.silentPending) {
      setFeedback("");
    }

    try {
      const result = await request<ConfirmResult>("/blockchain/confirm-transfer", {
        method: "POST",
        body: JSON.stringify({ transactionId: claimRequest.transactionId }),
      });

      setClaimReason(result.reason);
      setClaimRequest((current) =>
        current
          ? {
              ...current,
              claimStatus: result.status,
            }
          : current,
      );

      if (result.status === "confirmed") {
        setPollAttempt(0);
        setFeedback("Payment confirmed on-chain. Earnings updated.");
        await loadData(false);
      } else if (result.status === "failed") {
        setPollAttempt(0);
        setFeedback(result.errorMessage || "The transfer was found but did not match the expected payout details.");
        await loadData(false);
      } else if (result.status === "expired") {
        setPollAttempt(0);
        setFeedback(result.errorMessage || "This claim expired before a matching payment was detected. Create a new claim to try again.");
        await loadData(false);
      } else {
        if (!options?.silentPending) {
          setFeedback(
            result.reason === "awaiting_confirmation"
              ? "Payment was found and is still confirming on-chain. We’ll keep checking."
              : "Waiting for a matching payment on-chain. Complete the wallet transfer and try again.",
          );
        }
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to check claim status");
    } finally {
      if (!options?.silentPending) {
        setActionLoading((prev) => ({ ...prev, checkClaimStatus: false }));
      }
      setLoading(false);
    }
  };

  const saveWalletAddress = async () => {
    if (!walletAddress.trim()) {
      setFeedback("Enter a wallet address before saving.");
      return;
    }

    setActionLoading((prev) => ({ ...prev, saveWallet: true }));
    setLoading(true);
    setFeedback("");

    try {
      await request<{ walletAddress: string }>("/blockchain/connect-wallet", {
        method: "POST",
        body: JSON.stringify({ walletAddress: walletAddress.trim() }),
      });

      setWalletAddress(walletAddress.trim());
      setFeedback("Wallet address saved successfully.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to save wallet address");
    } finally {
      setActionLoading((prev) => ({ ...prev, saveWallet: false }));
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user?.role]);

  useEffect(() => {
    setWalletAddress(user?.walletAddress ?? "");
  }, [user?.walletAddress]);

  useEffect(() => {
    if (!claimRequest?.transactionId || claimRequest.claimStatus === "confirmed" || claimRequest.claimStatus === "failed" || claimRequest.claimStatus === "expired") {
      return;
    }

    if (pollAttempt >= POLL_DELAYS_MS.length) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void checkClaimStatus({ silentPending: true });
      setPollAttempt((attempt) => attempt + 1);
    }, POLL_DELAYS_MS[pollAttempt]);

    return () => window.clearTimeout(timeout);
  }, [claimRequest?.transactionId, claimRequest?.claimStatus, pollAttempt]);

  const contributorClaimTransactions = transactions.filter((tx) => tx.metadata?.type === "contributor_payout");

  if (user?.role !== "contributor") {
    return <article className="card rounded-[1.75rem] p-6 text-sm text-red-700">This page is only available for contributors.</article>;
  }

  return (
    <section className="space-y-6">
      <article className="card rounded-[1.75rem] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow text-xs text-muted">Contributor Finance</p>
            <h1 className="mt-2 font-mono text-3xl font-semibold tracking-[-0.04em]">Earnings</h1>
            <p className="mt-2 text-sm text-muted">
              Claim payouts in batch whenever you want. Waiting can increase payout size as more accepted labels accumulate.
            </p>
          </div>
          <button
            className="btn-secondary"
            disabled={loading || actionLoading.refresh}
            onClick={async () => {
              setActionLoading((prev) => ({ ...prev, refresh: true }));
              try {
                await loadData();
              } finally {
                setActionLoading((prev) => ({ ...prev, refresh: false }));
              }
            }}
            type="button"
          >
            {actionLoading.refresh ? renderLoadingLabel("Refreshing...") : "Refresh"}
          </button>
        </div>
      </article>

      {feedback ? <article className="card rounded-[1.75rem] p-4 text-sm">{feedback}</article> : null}

      <div className="grid gap-5 md:grid-cols-2">
        <article className="card rounded-[1.75rem] p-6">
          <h2 className="font-semibold">Pending payout</h2>
          <p className="mt-2 text-3xl font-bold">{pending?.totalPendingSOL ?? 0} SOL</p>
          <p className="mt-1 text-sm text-muted">Across {pending?.totalPendingCount ?? 0} payout items</p>

          <button
            className="btn-primary mt-4"
            disabled={loading || actionLoading.claimBatchPayout || !walletAddress.trim() || !pending?.totalPendingCount}
            onClick={() => void claimBatchPayout()}
            type="button"
          >
            {actionLoading.claimBatchPayout ? renderLoadingLabel("Creating claim...") : "Claim all pending in batch"}
          </button>

          {!walletAddress.trim() ? (
            <p className="mt-3 text-sm text-amber-700">Save a Solana wallet address below before creating a claim.</p>
          ) : null}

          {pending?.totalPendingCount === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No payout is stuck right now. This usually means accepted labels have not been converted into claimable earnings yet.
            </p>
          ) : null}

          <div className="mt-4 space-y-2 max-h-56 overflow-y-auto">
            {pending?.payouts?.map((payout) => (
              <div key={payout.id} className="rounded-lg border border-black/10 bg-white/60 p-3 text-sm">
                <p className="font-medium">{payout.amountSOL} SOL</p>
                <p className="text-xs text-muted">Dataset: {payout.dataset?.name ?? "Unknown"}</p>
                <p className="text-xs text-muted">Status: {payout.status}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="card rounded-[1.75rem] p-6">
          <h2 className="font-semibold">Recent claim requests</h2>
          <div className="mt-3 space-y-2 max-h-64 overflow-y-auto">
            {contributorClaimTransactions.map((tx) => (
              <div key={tx.id} className="rounded-lg border border-black/10 bg-white/60 p-3 text-sm">
                <p className={`font-medium ${getClaimTone(tx.metadata?.claimStatus ?? tx.status)}`}>
                  {getClaimLabel(tx.metadata?.claimStatus ?? tx.status)}
                </p>
                <p className="text-muted">{tx.amount} SOL</p>
                <p className="text-xs text-muted">Network: {tx.metadata?.network ?? "unknown"}</p>
                <p className="text-xs text-muted">{new Date(tx.createdAt).toLocaleString()}</p>
                {tx.errorMessage ? <p className="mt-1 text-xs text-red-700">{tx.errorMessage}</p> : null}
              </div>
            ))}
            {!contributorClaimTransactions.length ? <p className="text-sm text-muted">No payout claim requests yet.</p> : null}
          </div>
        </article>
      </div>

      <article className="card rounded-[1.75rem] p-6">
        <h2 className="font-semibold">Wallet address</h2>
        <p className="mt-1 text-sm text-muted">Set the Solana wallet where your payout claims are directed.</p>
        <div className="mt-3 flex flex-col gap-3 md:flex-row">
          <input
            className="field flex-1"
            onChange={(event) => setWalletAddress(event.target.value)}
            placeholder="Solana wallet address (base58)"
            value={walletAddress}
          />
          <button className="btn-secondary" disabled={loading} onClick={() => void saveWalletAddress()} type="button">
            {actionLoading.saveWallet ? renderLoadingLabel("Saving...") : "Save wallet"}
          </button>
        </div>
      </article>

      {claimRequest ? (
        <article className="card rounded-[1.75rem] p-6">
          <h2 className="font-semibold">Current claim request</h2>
          <p className="mt-2 text-sm text-muted">Amount: {claimRequest.amountSOL} SOL | Network: {claimRequest.network}</p>
          <p className={`mt-1 text-sm font-medium ${getClaimTone(claimRequest.claimStatus)}`}>
            Status: {getClaimLabel(claimRequest.claimStatus, claimReason)}
          </p>
          {claimRequest.claimExpiresAt ? (
            <p className="text-xs text-muted">Expires: {new Date(claimRequest.claimExpiresAt).toLocaleString()}</p>
          ) : null}
          <p className="text-xs text-muted">Reference: {claimRequest.reference}</p>
          <a className="mt-2 block break-all text-xs underline" href={claimRequest.paymentUrl}>
            {claimRequest.paymentUrl}
          </a>
          <img alt="Claim payout QR" className="mt-3 h-44 w-44 rounded-lg border border-black/10" src={claimRequest.qrCode} />

          <button
            className="btn-secondary mt-3"
            disabled={loading || actionLoading.checkClaimStatus}
            onClick={() => void checkClaimStatus()}
            type="button"
          >
            {actionLoading.checkClaimStatus ? renderLoadingLabel("Checking...") : "Check payment status"}
          </button>
        </article>
      ) : null}
    </section>
  );
}
