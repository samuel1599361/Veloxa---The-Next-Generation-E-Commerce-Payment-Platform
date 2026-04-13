import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, AmlSeverity } from '@prisma/client';
import { AuditService } from './audit.service';

@Injectable()
export class AmlService {
  private readonly logger = new Logger(AmlService.name);
  private prisma = new PrismaClient();

  constructor(private auditService: AuditService) {}

  /**
   * Evaluates a transaction pre-authorization for ML typologies.
   */
  async evaluateTransactionRisk(
    merchantId: string, 
    customerId: string, 
    amount: number, 
    customerCountry: string,
    merchantCountry: string = 'NG' // Defaulting to Nigeria for this example
  ): Promise<{ allowed: boolean; reason?: string }> {
    
    // 1. GEO-RISK: Check for suspicious cross-border flow
    const highRiskCountries = ['SY', 'KP', 'IR']; // Syria, North Korea, Iran
    if (highRiskCountries.includes(customerCountry)) {
      await this.flagTransaction(merchantId, 'GEO_SANCTION_MATCH', AmlSeverity.CRITICAL);
      return { allowed: false, reason: 'Transaction blocked due to OFAC/Sanctions list collision.' };
    }

    // 2. VELOCITY CHECK: Has this customer tried to spend > $20k today?
    // Using a mocked sliding window query representation
    const dailyVolume = await this.prisma.transaction.aggregate({
      where: {
        merchantId,
        customerEmail: customerId,
        createdAt: { gte: new Date(new Date().setHours(0,0,0,0)) }
      },
      _sum: { amount: true }
    });

    const totalToday = Number(dailyVolume._sum.amount || 0) + amount;

    if (totalToday > 20000) {
      await this.flagTransaction(merchantId, 'HIGH_VELOCITY_ANOMALY', AmlSeverity.HIGH);
      // We block critical limits but perhaps just warn on medium limits.
      return { allowed: false, reason: 'Transaction blocked due to AML Velocity thresholds.' };
    }

    return { allowed: true };
  }

  /**
   * Creates an immutable record for the Compliance Officer Dashboard
   */
  private async flagTransaction(merchantId: string, reason: string, severity: AmlSeverity) {
    this.logger.warn(`AML FLAG TRIGGERED: Merchant ${merchantId} | ${reason} | ${severity}`);
    
    const flag = await this.prisma.amlFlag.create({
      data: {
        merchantId,
        reason,
        severity
      }
    });

    // Write-Once-Read-Many logging
    await this.auditService.logComplianceEvent('AML_FLAG_GENERATED', { 
      flagId: flag.id, 
      reason, 
      severity 
    });

    // If critical, trigger a temporary wallet freeze (pseudo-code)
    if (severity === AmlSeverity.CRITICAL) {
       await this.prisma.wallet.updateMany({
         where: { merchantId },
         data: { status: 'FROZEN' }
       });
       this.logger.error(`Merchant ${merchantId} WALLET FROZEN due to CRITICAL AML event.`);
    }
  }
}
