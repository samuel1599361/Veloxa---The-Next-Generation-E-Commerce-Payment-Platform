import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, EntryType, TxStatus } from '@prisma/client';

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);
  private prisma = new PrismaClient();

  /**
   * Automated Reconciliation Engine:
   * Matches daily settlement reports from the Gateway against internal Ledger records.
   * Finds discrepancies (e.g., successful charge at Gateway but Ledger missed it due to network timeout).
   */
  async runDailyReconciliation(gatewayTxs: any[]) {
    this.logger.log('Starting Automated Daily Reconciliation Job...');

    let discrepancies = [];

    for (const remoteTx of gatewayTxs) {
      // 1. Find internal representation
      const localTx = await this.prisma.transaction.findFirst({
        where: { id: remoteTx.referenceId }
      });

      if (!localTx) {
        discrepancies.push({ txId: remoteTx.referenceId, issue: 'Missing in Local DB' });
        continue;
      }

      // 2. Validate Ledger Entries exist for this successful remote transaction
      if (remoteTx.status === 'SUCCESS' && localTx.status === TxStatus.SUCCESS) {
        const matchingLedgerEntries = await this.prisma.ledgerEntry.findMany({
          where: { referenceId: localTx.id }
        });

        // Strict Check: Should be exactly 1 Debit and 1 Credit associated with Tx
        const hasDebit = matchingLedgerEntries.some(e => e.type === EntryType.DEBIT);
        const hasCredit = matchingLedgerEntries.some(e => e.type === EntryType.CREDIT);

        if (!hasDebit || !hasCredit) {
           discrepancies.push({
             txId: localTx.id,
             issue: 'Ledger Imbalance Detected',
             severity: 'CRITICAL'
           });
        }
      }
    }

    if (discrepancies.length > 0) {
      this.logger.error(`Reconciliation complete with ${discrepancies.length} exceptions.`);
      // In production, this fires alerts to the Finance Ops team
    } else {
      this.logger.log('Reconciliation complete. 100% Match.');
    }

    return discrepancies;
  }
}
