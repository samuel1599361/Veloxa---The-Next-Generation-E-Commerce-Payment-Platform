import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaClient, KycTier } from '@prisma/client';

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);
  private prisma = new PrismaClient();

  /**
   * Evaluates Merchant limits before allowing transactions to proceed.
   */
  async enforceKycLimits(merchantId: string, transactionAmount: number): Promise<boolean> {
    const merchant = await this.prisma.merchant.findUnique({
      where: { id: merchantId }
    });

    if (!merchant) throw new BadRequestException('Merchant not found.');

    switch (merchant.kycTier) {
      case KycTier.UNVERIFIED:
        throw new BadRequestException('Merchant unverified. Account restricted.');
        
      case KycTier.TIER_1:
        // Tier 1: Basic details only. Limit of $500 per transaction.
        if (transactionAmount > 500) {
           throw new BadRequestException('Transaction exceeds Tier 1 limit of $500. Upgrade KYC.');
        }
        break;

      case KycTier.TIER_2:
        // Tier 2: Valid Govt ID provided. Limit of $10,000 per transaction.
        if (transactionAmount > 10000) {
           throw new BadRequestException('Transaction exceeds Tier 2 limit. Upgrade to Tier 3 (Business).');
        }
        break;

      case KycTier.TIER_3:
        // Tier 3: Fully verified business (UBOs + Incorporation Docs). Unlimited.
        break;

      case KycTier.SUSPENDED:
      case KycTier.REJECTED:
        throw new BadRequestException('Merchant account is suspended due to compliance violations.');
    }

    return true;
  }

  /**
   * Stub: Submits document to 3rd party identity provider (e.g., Smile Identity or Onfido)
   */
  async submitKycDocument(merchantId: string, documentUri: string, idType: string) {
    this.logger.log(`Submitting document ${idType} to verification provider for ${merchantId}...`);
    
    // Simulate async 3rd-party verification pipeline
    setTimeout(() => this.simulateProviderCallback(merchantId, true), 3000);
    
    return { status: 'PENDING_VERIFICATION' };
  }

  private async simulateProviderCallback(merchantId: string, passed: boolean) {
     if (passed) {
       await this.prisma.merchant.update({
         where: { id: merchantId },
         data: { kycTier: KycTier.TIER_2 }
       });
       this.logger.log(`Merchant ${merchantId} upgraded to TIER 2.`);
     } else {
       await this.prisma.merchant.update({
         where: { id: merchantId },
         data: { kycTier: KycTier.REJECTED }
       });
       this.logger.warn(`Merchant ${merchantId} FAILED KYC verification.`);
     }
  }
}
