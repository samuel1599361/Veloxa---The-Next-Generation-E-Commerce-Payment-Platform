import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  private prisma = new PrismaClient();

  /**
   * Generates WORM-compliant (Write-Once-Read-Many) logs for regulatory bodies.
   * Modifying or deleting these logs from the DB layer should be physically restricted by DB roles.
   */
  async logComplianceEvent(action: string, details: any, actorId: string = 'SYSTEM') {
    this.logger.log(`WORM AUDIT: ${action} by ${actorId}`);
    
    await this.prisma.auditLog.create({
      data: {
        action,
        details,
        actorId,
        // Immutable timestamp inserted by Prisma default(now())
      }
    });
  }

  /**
   * Retrieves an exportable JSON mapping for FinCEN or FCA reporting 
   * (e.g., Suspicious Activity Reports).
   */
  async exportSARData(merchantId: string, startDate: Date, endDate: Date) {
    return this.prisma.auditLog.findMany({
      where: {
        AND: [
          { createdAt: { gte: startDate } },
          { createdAt: { lte: endDate } },
          { details: { path: ['merchantId'], equals: merchantId } } 
        ]
      },
      orderBy: { createdAt: 'desc' }
    });
  }
}
