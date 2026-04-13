import { Module } from '@nestjs/common';
import { LedgerService } from './modules/ledger/ledger.service';
import { PaymentService } from './modules/payment/payment.service';
import { SettlementService } from './modules/settlement/settlement.service';
import { ReconciliationService } from './modules/reconciliation/reconciliation.service';
import { KycService } from './modules/compliance/kyc.service';
import { AmlService } from './modules/compliance/aml.service';
import { AuditService } from './modules/compliance/audit.service';
import { KeyManagementService } from './modules/security/key-management.service';
import { SiemLogger } from './modules/security/siem.logger';
import { PciDssMiddleware } from './modules/security/pci-dss.middleware';
import { MiddlewareConsumer, RequestMethod } from '@nestjs/common';

@Module({
  imports: [],
  controllers: [],
  providers: [
    LedgerService,
    PaymentService,
    SettlementService,
    ReconciliationService,
    KycService,
    AmlService,
    AuditService,
    KeyManagementService,
    SiemLogger
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    // Apply DLP and PCI interceptor to all incoming REST traffic
    consumer
      .apply(PciDssMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
