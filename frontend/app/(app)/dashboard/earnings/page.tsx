"use client";

import { useEffect, useState } from "react";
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
  createdAt: string;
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
};

export default function EarningsPage() {
  const { user, accessToken } = useAuth();
  const [pending, setPending] = useState<PendingPayout | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [claimRequest, setClaimRequest] = useState<PaymentRequest | null>(null);
  const [walletAddress, setWalletAddress] = useState(user?.walletAddress ?? "");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");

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
    setLoading(true);
    setFeedback("");

    try {
      const data = await request<PaymentRequest>("/payouts/claim", {
        method: "POST",
        body: JSON.stringify({}),
      });

      setClaimRequest(data);
      setFeedback("Batch claim created. Use the payment URL/QR to complete payout, then verify status.");
      await loadData(false);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to create batch claim");
    } finally {
      setLoading(false);
    }
  };

  const checkClaimStatus = async () => {
    if (!claimRequest?.transactionId) {
      return;
    }

    setLoading(true);
    setFeedback("");

    try {
      const result = await request<{ status: string; signature?: string }>("/blockchain/confirm-transfer", {
        method: "POST",
        body: JSON.stringify({ transactionId: claimRequest.transactionId }),
      });

      if (result.status === "confirmed") {
        setFeedback("Payment confirmed on-chain. Earnings updated.");
        await loadData(false);
      } else {
        setFeedback("Payment not confirmed yet. Try again after the transfer is completed.");
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Failed to check claim status");
    } finally {
      setLoading(false);
    }
  };

  const saveWalletAddress = async () => {
    if (!walletAddress.trim()) {
      setFeedback("Enter a wallet address before saving.");
      return;
    }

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
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user?.role]);

  useEffect(() => {
    setWalletAddress(user?.walletAddress ?? "");
  }, [user?.walletAddress]);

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
          <button className="btn-secondary" disabled={loading} onClick={() => void loadData()} type="button">
            Refresh
          </button>
        </div>
      </article>

      {feedback ? <article className="card rounded-[1.75rem] p-4 text-sm">{feedback}</article> : null}

      <div className="grid gap-5 md:grid-cols-2">
        <article className="card rounded-[1.75rem] p-6">
          <h2 className="font-semibold">Pending payout</h2>
          <p className="mt-2 text-3xl font-bold">{pending?.totalPendingSOL ?? 0} SOL</p>
          <p className="mt-1 text-sm text-muted">Across {pending?.totalPendingCount ?? 0} payout items</p>

          <button className="btn-primary mt-4" disabled={loading} onClick={() => void claimBatchPayout()} type="button">
            Claim all pending in batch
          </button>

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
          <h2 className="font-semibold">Recent transactions</h2>
          <div className="mt-3 space-y-2 max-h-64 overflow-y-auto">
            {transactions.map((tx) => (
              <div key={tx.id} className="rounded-lg border border-black/10 bg-white/60 p-3 text-sm">
                <p className="font-medium">{tx.status}</p>
                <p className="text-muted">{tx.amount} SOL</p>
                <p className="text-xs text-muted">{new Date(tx.createdAt).toLocaleString()}</p>
              </div>
            ))}
            {!transactions.length ? <p className="text-sm text-muted">No transactions yet.</p> : null}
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
            Save wallet
          </button>
        </div>
      </article>

      {claimRequest ? (
        <article className="card rounded-[1.75rem] p-6">
          <h2 className="font-semibold">Current claim request</h2>
          <p className="mt-2 text-sm text-muted">Amount: {claimRequest.amountSOL} SOL | Network: {claimRequest.network}</p>
          <p className="text-xs text-muted">Reference: {claimRequest.reference}</p>
          <a className="mt-2 block break-all text-xs underline" href={claimRequest.paymentUrl}>
            {claimRequest.paymentUrl}
          </a>
          <img alt="Claim payout QR" className="mt-3 h-44 w-44 rounded-lg border border-black/10" src={claimRequest.qrCode} />

          <button className="btn-secondary mt-3" disabled={loading} onClick={() => void checkClaimStatus()} type="button">
            Check payment status
          </button>
        </article>
      ) : null}
    </section>
  );
}
