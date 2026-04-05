import BigNumber from 'bignumber.js';
import { Prisma } from '../generated/prisma/index.js';
import QRCode from 'qrcode';
import { Connection, Finality, Keypair, PublicKey } from '@solana/web3.js';
import { config } from '../config/index.js';
import { logger } from '../config/logger.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import { TransactionStatus } from '../types/index.js';
import { encodeSolanaPayUrl, findTransferReference, validateSolTransfer } from '../utils/solanaPay.js';

const CLAIM_EXPIRY_MS = 30 * 60 * 1000;
const CONFIRMATION_COMMITMENT: Finality = 'confirmed';

type TransactionMetadata = Record<string, unknown>;

type ContributorPayoutMetadata = TransactionMetadata & {
  type: 'contributor_payout';
  payoutIds: string[];
  contributorId: string;
  datasetId: string | null;
  reference: string;
  paymentUrl: string;
  network: string;
  createdBy: string;
  claimStatus: 'awaiting_payment' | 'confirmed' | 'failed' | 'expired';
  claimExpiresAt: string;
};

export class BlockchainService {
  private connection: Connection;
  private readonly networkLabel: string;

  constructor() {
    this.connection = new Connection(config.blockchain.solanaRpcUrl, CONFIRMATION_COMMITMENT);
    this.networkLabel = this.normalizeNetworkLabel(config.blockchain.network);
    this.validateConfiguredTreasuryWallet();
  }

  private toPublicKey(address: string, fieldLabel: string): PublicKey {
    try {
      return new PublicKey(address);
    } catch {
      throw new AppError(`${fieldLabel} is not a valid Solana address`, 400);
    }
  }

  private async buildQrCode(url: string) {
    return QRCode.toDataURL(url, {
      width: 256,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });
  }

  private normalizeNetworkLabel(network: string) {
    return network.trim().toLowerCase() || 'devnet';
  }

  private validateConfiguredTreasuryWallet() {
    if (!config.blockchain.projectTreasuryWallet) {
      return;
    }

    this.toPublicKey(config.blockchain.projectTreasuryWallet, 'PROJECT_TREASURY_WALLET');
  }

  private getMetadataObject(metadata: unknown): TransactionMetadata | null {
    return metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? (metadata as TransactionMetadata)
      : null;
  }

  private getContributorPayoutMetadata(metadata: unknown): ContributorPayoutMetadata | null {
    const data = this.getMetadataObject(metadata);
    if (!data || data.type !== 'contributor_payout') {
      return null;
    }

    if (
      !Array.isArray(data.payoutIds) ||
      typeof data.contributorId !== 'string' ||
      typeof data.reference !== 'string' ||
      typeof data.paymentUrl !== 'string' ||
      typeof data.claimExpiresAt !== 'string' ||
      typeof data.claimStatus !== 'string'
    ) {
      return null;
    }

    return {
      type: 'contributor_payout',
      payoutIds: data.payoutIds.filter((item): item is string => typeof item === 'string'),
      datasetId: typeof data.datasetId === 'string' ? data.datasetId : null,
      contributorId: data.contributorId,
      reference: data.reference,
      paymentUrl: data.paymentUrl,
      createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
      network: typeof data.network === 'string' ? data.network : this.networkLabel,
      claimExpiresAt: data.claimExpiresAt,
      claimStatus:
        data.claimStatus === 'confirmed' ||
        data.claimStatus === 'failed' ||
        data.claimStatus === 'expired'
          ? data.claimStatus
          : 'awaiting_payment',
    };
  }

  private getClaimExpiryDate() {
    return new Date(Date.now() + CLAIM_EXPIRY_MS);
  }

  private isClaimExpired(metadata: ContributorPayoutMetadata) {
    return new Date(metadata.claimExpiresAt).getTime() <= Date.now();
  }

  private isReferenceNotFoundError(error: unknown) {
    return error instanceof Error && /not found/i.test(error.message);
  }

  private isRpcError(error: unknown) {
    if (!(error instanceof Error)) {
      return false;
    }

    return /(rpc|fetch|network|timed out|timeout|503|429|connection)/i.test(error.message);
  }

  private isInvalidTransferError(error: unknown) {
    if (!(error instanceof Error)) {
      return false;
    }

    return /(recipient|amount|reference|memo|mint|expected|validate)/i.test(error.message);
  }

  private async updateTransactionState(
    transactionId: string,
    status: TransactionStatus,
    metadata: Prisma.InputJsonValue,
    errorMessage: string | null,
    transactionHash?: string
  ) {
    return prisma.transaction.update({
      where: { id: transactionId },
      data: {
        status,
        metadata,
        errorMessage,
        transactionHash,
        completedAt: status === TransactionStatus.COMPLETED || status === TransactionStatus.FAILED ? new Date() : null,
      },
    });
  }

  private async markClaimAsFailed(
    transactionId: string,
    metadata: ContributorPayoutMetadata,
    claimStatus: 'failed' | 'expired',
    errorMessage: string,
    transactionHash?: string
  ) {
    return this.updateTransactionState(
      transactionId,
      TransactionStatus.FAILED,
      {
        ...metadata,
        claimStatus,
      },
      errorMessage,
      transactionHash
    );
  }

  private async findActiveContributorClaim(contributorId: string, datasetId?: string) {
    const transactions = await prisma.transaction.findMany({
      where: {
        userId: contributorId,
        status: TransactionStatus.PENDING,
      },
      orderBy: { createdAt: 'desc' },
    });

    for (const transaction of transactions) {
      const metadata = this.getContributorPayoutMetadata(transaction.metadata);
      if (!metadata) {
        continue;
      }

      if (datasetId && metadata.datasetId !== datasetId) {
        continue;
      }

      if (!datasetId && metadata.datasetId) {
        continue;
      }

      if (this.isClaimExpired(metadata)) {
        await this.markClaimAsFailed(
          transaction.id,
          metadata,
          'expired',
          'Claim request expired before a matching payment was detected.'
        );
        continue;
      }

      return { transaction, metadata };
    }

    return null;
  }

  private async getProjectRecipientAddress(datasetId: string) {
    const dataset = await prisma.dataset.findUnique({ where: { id: datasetId } });

    if (!dataset) {
      throw new AppError('Dataset not found', 404);
    }

    const schemaObject =
      dataset.schema && typeof dataset.schema === 'object' && !Array.isArray(dataset.schema)
        ? (dataset.schema as Record<string, unknown>)
        : {};

    const projectWallet =
      (typeof schemaObject.projectWalletAddress === 'string' && schemaObject.projectWalletAddress) ||
      config.blockchain.projectTreasuryWallet;

    if (!projectWallet) {
      throw new AppError('Project treasury wallet is not configured', 500);
    }

    return {
      dataset,
      projectWallet,
    };
  }

  async createProjectFundingRequest(params: {
    adminUserId: string;
    datasetId: string;
    amountSOL: number;
    label?: string;
    message?: string;
    memo?: string;
  }) {
    const { dataset, projectWallet } = await this.getProjectRecipientAddress(params.datasetId);
    const recipient = this.toPublicKey(projectWallet, 'Project wallet');
    const reference = Keypair.generate().publicKey;
    const amount = new BigNumber(params.amountSOL);

    const url = encodeSolanaPayUrl({
      recipient,
      amount: amount.toString(10),
      reference,
      label: params.label ?? `Annotex - ${dataset.name}`,
      message: params.message ?? `Fund dataset ${dataset.name}`,
      memo: params.memo ?? `fund:${dataset.id}`,
    });

    const paymentUrl = url.toString();
    const qrCode = await this.buildQrCode(paymentUrl);

    const transaction = await prisma.transaction.create({
      data: {
        userId: params.adminUserId,
        amount: params.amountSOL,
        status: TransactionStatus.PENDING,
        toAddress: projectWallet,
        description: `Project funding request for dataset ${dataset.name}`,
        metadata: {
          type: 'project_funding',
          datasetId: dataset.id,
          reference: reference.toBase58(),
          paymentUrl,
          network: this.networkLabel,
        },
      },
    });

    return {
      transactionId: transaction.id,
      paymentUrl,
      qrCode,
      reference: reference.toBase58(),
      recipient: projectWallet,
      amountSOL: params.amountSOL,
      network: this.networkLabel,
    };
  }

  async createContributorPayoutRequest(params: {
    adminUserId: string;
    contributorId: string;
    datasetId?: string;
    label?: string;
    message?: string;
  }) {
    const contributor = await prisma.user.findUnique({ where: { id: params.contributorId } });

    if (!contributor) {
      throw new AppError('Contributor not found', 404);
    }

    const contributorWalletAddress = contributor.walletAddress;

    if (!contributorWalletAddress) {
      throw new AppError('Contributor has not connected a Solana wallet', 400);
    }

    const reusableClaim = await this.findActiveContributorClaim(params.contributorId, params.datasetId);
    if (reusableClaim) {
      logger.info('Reusing active contributor payout claim', {
        contributorId: params.contributorId,
        transactionId: reusableClaim.transaction.id,
        payoutIds: reusableClaim.metadata.payoutIds,
        reference: reusableClaim.metadata.reference,
        network: this.networkLabel,
        rpcUrl: config.blockchain.solanaRpcUrl,
      });

      return {
        transactionId: reusableClaim.transaction.id,
        paymentUrl: reusableClaim.metadata.paymentUrl,
        qrCode: await this.buildQrCode(reusableClaim.metadata.paymentUrl),
        reference: reusableClaim.metadata.reference,
        recipient: contributorWalletAddress,
        amountSOL: reusableClaim.transaction.amount,
        payoutCount: reusableClaim.metadata.payoutIds.length,
        network: this.networkLabel,
        claimStatus: reusableClaim.metadata.claimStatus,
        claimExpiresAt: reusableClaim.metadata.claimExpiresAt,
      };
    }

    const where = params.datasetId
      ? {
          contributorId: params.contributorId,
          datasetId: params.datasetId,
          status: 'pending',
        }
      : {
          contributorId: params.contributorId,
          status: 'pending',
        };

    const pendingPayouts = await prisma.payout.findMany({ where });

    if (pendingPayouts.length === 0) {
      throw new AppError('No pending contributor earnings found', 400);
    }

    const totalAmountSOL = pendingPayouts.reduce((sum: number, payout) => sum + payout.amountSOL, 0);
    const recipient = this.toPublicKey(contributorWalletAddress, 'Contributor wallet');
    const reference = Keypair.generate().publicKey;
    const payoutIds = pendingPayouts.map((payout) => payout.id);

    const url = encodeSolanaPayUrl({
      recipient,
      amount: new BigNumber(totalAmountSOL).toString(10),
      reference,
      label: params.label ?? 'Annotex Contributor Payout',
      message: params.message ?? `Payout for ${contributor.firstName} ${contributor.lastName}`,
      memo: `payout:${contributor.id}`,
    });

    const paymentUrl = url.toString();
    const qrCode = await this.buildQrCode(paymentUrl);
    const claimExpiresAt = this.getClaimExpiryDate();

    logger.info('Creating contributor payout claim', {
      contributorId: params.contributorId,
      payoutIds,
      datasetId: params.datasetId ?? null,
      reference: reference.toBase58(),
      network: this.networkLabel,
      rpcUrl: config.blockchain.solanaRpcUrl,
    });

    const transaction = await prisma.transaction.create({
      data: {
        userId: params.contributorId,
        amount: totalAmountSOL,
        status: TransactionStatus.PENDING,
        toAddress: contributorWalletAddress,
        fromAddress: config.blockchain.projectTreasuryWallet || undefined,
        description: `Contributor payout request (${pendingPayouts.length} labels)`,
        metadata: {
          type: 'contributor_payout',
          payoutIds,
          contributorId: params.contributorId,
          datasetId: params.datasetId ?? null,
          reference: reference.toBase58(),
          paymentUrl,
          network: this.networkLabel,
          createdBy: params.adminUserId,
          claimStatus: 'awaiting_payment',
          claimExpiresAt: claimExpiresAt.toISOString(),
        },
      },
    });

    return {
      transactionId: transaction.id,
      paymentUrl,
      qrCode,
      reference: reference.toBase58(),
      recipient: contributorWalletAddress,
      amountSOL: totalAmountSOL,
      payoutCount: pendingPayouts.length,
      network: this.networkLabel,
      claimStatus: 'awaiting_payment',
      claimExpiresAt: claimExpiresAt.toISOString(),
    };
  }

  async confirmTransferRequest(transactionId: string) {
    const transaction = await prisma.transaction.findUnique({ where: { id: transactionId } });

    if (!transaction) {
      throw new AppError('Transaction not found', 404);
    }

    if (transaction.status === TransactionStatus.COMPLETED) {
      return {
        status: 'confirmed',
        reason: 'already_confirmed',
        transaction,
        signature: transaction.transactionHash ?? undefined,
      };
    }

    const payoutMetadata = this.getContributorPayoutMetadata(transaction.metadata);
    if (transaction.status === TransactionStatus.FAILED && payoutMetadata) {
      return {
        status: payoutMetadata.claimStatus === 'expired' ? 'expired' : 'failed',
        reason: payoutMetadata.claimStatus === 'expired' ? 'expired_request' : 'invalid_transfer',
        transaction,
        errorMessage: transaction.errorMessage ?? undefined,
      };
    }

    const metadata = this.getMetadataObject(transaction.metadata);

    if (!metadata || typeof metadata.reference !== 'string') {
      throw new AppError('Transaction does not include a Solana Pay reference', 400);
    }

    logger.info('Confirming Solana transfer request', {
      transactionId,
      contributorId: payoutMetadata?.contributorId ?? transaction.userId,
      payoutIds: payoutMetadata?.payoutIds ?? [],
      reference: metadata.reference,
      network: this.networkLabel,
      rpcUrl: config.blockchain.solanaRpcUrl,
    });

    const recipient = this.toPublicKey(transaction.toAddress, 'Recipient wallet');
    const reference = this.toPublicKey(metadata.reference, 'Reference');

    let signature: string | undefined;

    try {
      const signatureInfo = await findTransferReference(this.connection, reference, { finality: CONFIRMATION_COMMITMENT });
      signature = signatureInfo.signature;
    } catch (error) {
      if (this.isReferenceNotFoundError(error)) {
        if (payoutMetadata && this.isClaimExpired(payoutMetadata)) {
          const expiredTransaction = await this.markClaimAsFailed(
            transaction.id,
            payoutMetadata,
            'expired',
            'Claim request expired before a matching payment was detected.'
          );

          return {
            status: 'expired',
            reason: 'expired_request',
            transaction: expiredTransaction,
            errorMessage: expiredTransaction.errorMessage ?? undefined,
          };
        }

        return {
          status: 'pending',
          reason: 'not_found_yet',
          transaction,
        };
      }

      if (this.isRpcError(error)) {
        logger.warn('RPC error while locating transfer reference', {
          transactionId,
          reference: metadata.reference,
          error: error instanceof Error ? error.message : String(error),
        });

        return {
          status: 'pending',
          reason: 'rpc_error',
          transaction,
        };
      }

      throw error;
    }

    const signatureStatuses = await this.connection.getSignatureStatuses([signature], {
      searchTransactionHistory: true,
    });
    const signatureStatus = signatureStatuses.value[0];

    if (!signatureStatus || signatureStatus.confirmationStatus === 'processed') {
      return {
        status: 'pending',
        reason: 'awaiting_confirmation',
        transaction,
        signature,
      };
    }

    if (signatureStatus.err) {
      const failedTransaction = payoutMetadata
        ? await this.markClaimAsFailed(
            transaction.id,
            payoutMetadata,
            'failed',
            'The Solana transaction was found, but it failed on-chain.',
            signature
          )
          : await this.updateTransactionState(
              transaction.id,
              TransactionStatus.FAILED,
              metadata as Prisma.InputJsonValue,
              'The Solana transaction was found, but it failed on-chain.',
              signature
            );

      return {
        status: 'failed',
        reason: 'invalid_transfer',
        transaction: failedTransaction,
        signature,
        errorMessage: failedTransaction.errorMessage ?? undefined,
      };
    }

    try {
      await validateSolTransfer(
        this.connection,
        signature,
        {
          recipient,
          amount: new BigNumber(transaction.amount).toString(10),
          reference,
        },
        {
          commitment: CONFIRMATION_COMMITMENT,
        }
      );
    } catch (error) {
      if (this.isRpcError(error)) {
        logger.warn('RPC error while validating transfer', {
          transactionId,
          signature,
          error: error instanceof Error ? error.message : String(error),
        });

        return {
          status: 'pending',
          reason: 'rpc_error',
          transaction,
          signature,
        };
      }

      if (this.isInvalidTransferError(error)) {
        const failedTransaction = payoutMetadata
          ? await this.markClaimAsFailed(
              transaction.id,
              payoutMetadata,
              'failed',
              error instanceof Error ? error.message : 'The transfer did not match the requested recipient, amount, or reference.',
              signature
            )
          : await this.updateTransactionState(
              transaction.id,
              TransactionStatus.FAILED,
              metadata as Prisma.InputJsonValue,
              error instanceof Error ? error.message : 'The transfer did not match the requested recipient, amount, or reference.',
              signature
            );

        return {
          status: 'failed',
          reason: 'invalid_transfer',
          transaction: failedTransaction,
          signature,
          errorMessage: failedTransaction.errorMessage ?? undefined,
        };
      }

      throw error;
    }

    const completed = await prisma.$transaction(async (tx) => {
      if (payoutMetadata?.payoutIds.length) {
        await tx.payout.updateMany({
          where: {
            id: { in: payoutMetadata.payoutIds },
            status: 'pending',
          },
          data: {
            status: 'processing',
          },
        });

        await tx.payout.updateMany({
          where: {
            id: { in: payoutMetadata.payoutIds },
            status: 'processing',
          },
          data: {
            status: 'completed',
            txHash: signature,
            processedAt: new Date(),
          },
        });
      }

      return tx.transaction.update({
        where: { id: transaction.id },
        data: {
          status: TransactionStatus.COMPLETED,
          transactionHash: signature,
          completedAt: new Date(),
          errorMessage: null,
          metadata: payoutMetadata
            ? {
                ...payoutMetadata,
                claimStatus: 'confirmed',
              } satisfies Prisma.InputJsonValue
            : (metadata as Prisma.InputJsonValue),
        },
      });
    });

    return {
      status: 'confirmed',
      reason: 'confirmed',
      transaction: completed,
      signature,
    };
  }

  /**
   * Connect wallet address to user account
   */
  async connectWallet(userId: string, walletAddress: string) {
    this.toPublicKey(walletAddress, 'Wallet address');

    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if wallet is already connected to another account
    const existingUser = await prisma.user.findUnique({
      where: { walletAddress },
    });

    if (existingUser && existingUser.id !== userId) {
      throw new AppError('Wallet is already connected to another account', 409);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { walletAddress },
    });

    logger.info(`Wallet ${walletAddress} connected to user ${userId}`);

    return { walletAddress: updatedUser.walletAddress };
  }

  /**
   * Process payout to user
   *
   * Backward-compatible endpoint used by old callers.
   * Internally creates a Solana Pay payout request transaction.
   */
  async processPayout(userId: string, amount: number) {
    const contributor = await prisma.user.findUnique({ where: { id: userId } });
    if (!contributor || !contributor.walletAddress) {
      throw new AppError('Contributor wallet not connected', 400);
    }

    const reference = Keypair.generate().publicKey;
    const url = encodeSolanaPayUrl({
      recipient: this.toPublicKey(contributor.walletAddress, 'Contributor wallet'),
      amount: new BigNumber(amount).toString(10),
      reference,
      label: 'Annotex Contributor Payout',
      message: `Manual payout for ${contributor.firstName} ${contributor.lastName}`,
      memo: `manual-payout:${contributor.id}`,
    });

    const transaction = await prisma.transaction.create({
      data: {
        userId,
        amount,
        toAddress: contributor.walletAddress,
        fromAddress: config.blockchain.projectTreasuryWallet || undefined,
        description: 'Manual contributor payout request',
        status: TransactionStatus.PENDING,
        metadata: {
          type: 'manual_contributor_payout',
          reference: reference.toBase58(),
          paymentUrl: url.toString(),
          network: this.networkLabel,
        },
      },
    });

    return transaction;
  }

  /**
   * Get transaction history for user
   */
  async getTransactions(
    userId: string,
    page: number = 1,
    limit: number = 10,
    includeAll: boolean = false
  ) {
    const skip = (page - 1) * limit;
    const where = includeAll ? undefined : { userId };

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.transaction.count({ where }),
    ]);

    return {
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get transaction by ID
   */
  async getTransactionById(transactionId: string) {
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        user: true,
      },
    });

    if (!transaction) {
      throw new AppError('Transaction not found', 404);
    }

    return transaction;
  }

  /**
   * Verify transaction on blockchain
   */
  async verifyTransaction(transactionHash: string) {
    try {
      const receipt = await this.connection.getSignatureStatus(transactionHash, {
        searchTransactionHistory: true,
      });
      const status = receipt.value?.confirmationStatus;

      return {
        verified: Boolean(receipt.value),
        status: status === 'processed' || status === 'confirmed' || status === 'finalized' ? 'success' : 'failed',
        confirmationStatus: status,
      };
    } catch (error) {
      logger.error('Transaction verification failed:', error);
      throw new AppError('Failed to verify transaction', 500);
    }
  }
}
