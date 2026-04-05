import { ParsedInstruction, PartiallyDecodedInstruction, PublicKey, Connection, Finality } from '@solana/web3.js';

type EncodeSolanaUrlParams = {
  recipient: PublicKey;
  amount?: string;
  reference?: PublicKey;
  label?: string;
  message?: string;
  memo?: string;
};

type FindReferenceResult = {
  signature: string;
};

type ValidateTransferParams = {
  recipient: PublicKey;
  amount: string;
  reference: PublicKey;
};

type ValidateTransferOptions = {
  commitment?: Finality;
};

function appendQueryParam(searchParams: URLSearchParams, key: string, value?: string) {
  if (value && value.trim()) {
    searchParams.set(key, value);
  }
}

export function encodeSolanaPayUrl(params: EncodeSolanaUrlParams): URL {
  const url = new URL(`solana:${params.recipient.toBase58()}`);

  appendQueryParam(url.searchParams, 'amount', params.amount);
  appendQueryParam(url.searchParams, 'reference', params.reference?.toBase58());
  appendQueryParam(url.searchParams, 'label', params.label);
  appendQueryParam(url.searchParams, 'message', params.message);
  appendQueryParam(url.searchParams, 'memo', params.memo);

  return url;
}

export async function findTransferReference(
  connection: Connection,
  reference: PublicKey,
  options?: { finality?: Finality }
): Promise<FindReferenceResult> {
  const signatures = await connection.getSignaturesForAddress(
    reference,
    { limit: 1 },
    options?.finality ?? 'confirmed'
  );

  if (!signatures.length) {
    throw new Error(`Reference ${reference.toBase58()} not found`);
  }

  return {
    signature: signatures[0].signature,
  };
}

function isParsedInstruction(
  instruction: ParsedInstruction | PartiallyDecodedInstruction
): instruction is ParsedInstruction {
  return 'parsed' in instruction;
}

function instructionMatchesTransfer(
  instruction: ParsedInstruction | PartiallyDecodedInstruction,
  recipient: string,
  expectedLamports: bigint
) {
  if (!isParsedInstruction(instruction)) {
    return false;
  }

  if (instruction.program !== 'system' || instruction.parsed?.type !== 'transfer') {
    return false;
  }

  const info = instruction.parsed.info as {
    destination?: string;
    lamports?: number | string;
  };

  const lamports = BigInt(info.lamports ?? 0);
  return info.destination === recipient && lamports === expectedLamports;
}

export async function validateSolTransfer(
  connection: Connection,
  signature: string,
  params: ValidateTransferParams,
  options?: ValidateTransferOptions
) {
  const tx = await connection.getParsedTransaction(signature, {
    commitment: options?.commitment ?? 'confirmed',
    maxSupportedTransactionVersion: 0,
  });

  if (!tx) {
    throw new Error(`Transaction ${signature} could not be loaded from RPC`);
  }

  const accountKeys = tx.transaction.message.accountKeys.map((entry) => entry.pubkey.toBase58());
  const reference = params.reference.toBase58();
  if (!accountKeys.includes(reference)) {
    throw new Error('Transfer reference does not match the expected Solana Pay reference');
  }

  const expectedLamports = BigInt(Math.round(Number(params.amount) * 1_000_000_000));
  const recipient = params.recipient.toBase58();
  const hasTransferInstruction = tx.transaction.message.instructions.some((instruction) =>
    instructionMatchesTransfer(instruction, recipient, expectedLamports)
  );

  if (!hasTransferInstruction) {
    throw new Error('Transfer recipient or amount does not match the payout request');
  }
}
