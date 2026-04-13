import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, PayoutStatus } from '@prisma/client';
import { LedgerService } from '../ledger/ledger.service';
import { Queue } from 'bullmq'; // Represents Redis Job Queue

@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);
  private prisma = new PrismaClient();
  private payoutQueue = new Queue('merchant-payouts'); // Attached to Redis

  constructor(private readonly ledgerService: LedgerService) {}

  /**
   * Run by Cron Job (e.g., every hour) to batch settle merchant balances
   */
  async triggerScheduledSettlements() {
    const merchants = await this.prisma.merchant.findMany({
      include: { wallets: true }
    });

    for (const merchant of merchants) {
      for (const wallet of merchant.wallets) {
        if (Number(wallet.balance) > 0) {
          await this.initiateInstantPayout(merchant.id, wallet.id, Number(wallet.balance));
        }
      }
    }
  }

  /**
   * Creates a payout record and pushes it to the Redis Queue for async processing
   */
  async initiateInstantPayout(merchantId: string, walletId: string, amount: number) {
    this.logger.log(`Initiating T+0 Payout of ${amount} for Merchant ${merchantId}`);

    const payout = await this.prisma.payout.create({
      data: {
        merchantId,
        amount,
        currency: 'NGN', // Simplified
      }
    });

    // 1. Debit wallet via strict ledger
    await this.ledgerService.recordDoubleEntry(
      walletId,
      'SYSTEM_SETTLEMENT_WALLET', // System master wallet
      amount,
      payout.id,
      `Payout withdrawal for ${merchantId}`
    );

    // 2. Offload to robust Redis Job Queue to handle actual bank transfer API
    await this.payoutQueue.add('process-payout', {
      payoutId: payout.id,
      merchantId,
      amount
    }, {
      attempts: 5,           // Built-in Payout Retry Workflow
      backoff: {
        type: 'exponential',
        delay: 5000         // Wait 5s, 25s, 125s... between bank transfer retries
      }
    });

    return payout;
  }
}
