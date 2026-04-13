import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PrismaClient, TxStatus } from '@prisma/client';
import { KycService } from '../compliance/kyc.service';
import { AmlService } from '../compliance/aml.service';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private prisma = new PrismaClient();

  constructor(private kycService: KycService, private amlService: AmlService) {}

  /**
   * Processes an incoming payment and uses the Smart Gateway Failover Engine
   * if the primary processor fails.
   */
  async processPayment(merchantId: string, amount: number, currency: string, customerEmail: string, customerCountry: string) {
    // Stage 0.A: Implement KYC Tier Gatekeeping
    await this.kycService.enforceKycLimits(merchantId, amount);

    // Stage 0.B: Implement AML Transaction Monitoring
    const amlCheck = await this.amlService.evaluateTransactionRisk(merchantId, customerEmail, amount, customerCountry);
    if (!amlCheck.allowed) {
      throw new UnauthorizedException(amlCheck.reason);
    }

    // Stage 1: Create pending transaction
    const tx = await this.prisma.transaction.create({
      data: { merchantId, amount, currency, customerEmail, customerCountry }
    });

    const gateways = ['Paystack', 'Flutterwave', 'Stripe'];
    let success = false;
    let actualGateway = null;

    // Stage 2: Smart Gateway Failover Engine
    for (const gateway of gateways) {
      try {
        this.logger.log(`Attempting charge via ${gateway}...`);
        await this.simulateGatewayCharge(gateway, amount);
        
        success = true;
        actualGateway = gateway;
        break; // Success! Exit failover loop.
      } catch (error) {
        this.logger.warn(`Gateway ${gateway} failed. Failing over...`);
        // Log the failure in Audit Log
        await this.prisma.auditLog.create({
          data: {
            transactionId: tx.id,
            action: 'FAILOVER_TRIGGERED',
            details: { failedGateway: gateway, reason: error.message }
          }
        });
      }
    }

    if (!success) {
      // Stage 3: All gateways failed
      await this.prisma.transaction.update({
        where: { id: tx.id },
        data: { status: TxStatus.FAILED }
      });
      throw new Error('All payment gateways failed. Payment declined.');
    }

    // Stage 4: Mark Success (Will later trigger Reconciliation & Ledger via webhooks)
    const updatedTx = await this.prisma.transaction.update({
      where: { id: tx.id },
      data: { 
        status: actualGateway === 'Paystack' ? TxStatus.SUCCESS : TxStatus.REROUTED_FAILOVER,
        gateway: actualGateway
      }
    });

    return updatedTx;
  }

  private async simulateGatewayCharge(gateway: string, amount: number): Promise<void> {
    // Simulating a 30% failure rate to demonstrate failover
    const isMockFailure = Math.random() < 0.3;
    if (isMockFailure) {
      throw new Error(`[Mock] ${gateway} service down (503)`);
    }
  }
}
