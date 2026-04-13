import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PrismaClient, EntryType } from '@prisma/client';

@Injectable()
export class LedgerService {
  private prisma = new PrismaClient();

  /**
   * Implements the strict Double-Entry Ledger System.
   * Records a Credit and a Debit simultaneously within a transaction.
   * If any part fails, the entire transaction rolls back ensuring zero data corruption.
   */
  async recordDoubleEntry(
    sourceWalletId: string,
    destinationWalletId: string,
    amount: number,
    referenceId: string,
    description: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Fetch current balances
      const sourceWallet = await tx.wallet.findUnique({ where: { id: sourceWalletId } });
      const destWallet = await tx.wallet.findUnique({ where: { id: destinationWalletId } });

      if (!sourceWallet || !destWallet) {
        throw new InternalServerErrorException('Wallets not found for ledger entry.');
      }

      if (Number(sourceWallet.balance) < amount) {
        throw new InternalServerErrorException('Insufficient funds in source wallet.');
      }

      // 2. Compute new balances
      const sourceNewBalance = Number(sourceWallet.balance) - amount;
      const destNewBalance = Number(destWallet.balance) + amount;

      // 3. Immutably track the DEBIT entry
      await tx.ledgerEntry.create({
        data: {
          walletId: sourceWalletId,
          type: EntryType.DEBIT,
          amount: amount,
          referenceId,
          balanceAfter: sourceNewBalance,
          description: description + ' (Debit)',
        },
      });

      // 4. Immutably track the CREDIT entry
      await tx.ledgerEntry.create({
        data: {
          walletId: destinationWalletId,
          type: EntryType.CREDIT,
          amount: amount,
          referenceId,
          balanceAfter: destNewBalance,
          description: description + ' (Credit)',
        },
      });

      // 5. Update authoritative balances
      await tx.wallet.update({
        where: { id: sourceWalletId },
        data: { balance: sourceNewBalance },
      });

      await tx.wallet.update({
        where: { id: destinationWalletId },
        data: { balance: destNewBalance },
      });

      return { sourceNewBalance, destNewBalance };
    });
  }
}
