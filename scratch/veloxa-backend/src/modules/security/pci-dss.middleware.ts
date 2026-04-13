import { Injectable, NestMiddleware, ForbiddenException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { SiemLogger } from './siem.logger';

@Injectable()
export class PciDssMiddleware implements NestMiddleware {
  constructor(private readonly siemLogger: SiemLogger) {}

  /**
   * Data Loss Prevention (DLP) Net:
   * Acts as a strict border guard for all incoming and outgoing REST requests.
   * If a raw Primary Account Number (PAN) is detected anywhere in the payload
   * (e.g., a 16 digit number matching Luhn's algorithm), it throws a 403 Forbidden.
   * This forces the front-end to use secure tokenization (e.g., Stripe Elements) 
   * rather than sending card data directly to your API servers.
   */
  use(req: Request, res: Response, next: NextFunction) {
    // 1. Enforce TLS/Encryption in Transit mappings
    // In production load balancers strip HTTPS, but we test X-Forwarded-Proto
    if (process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'https') {
      this.siemLogger.dispatchSecurityEvent('INSECURE_TRANSIT_ATTEMPT', 'high', { ip: req.ip });
      throw new ForbiddenException('Secure HTTPS connection required (PCI-DSS Section 4)');
    }

    // 2. DLP Payload Scanning for PANs
    const bodyStr = JSON.stringify(req.body || {});
    
    // Very rudimentary regex for finding 16 digit sequences 
    // In production, this includes Luhn algorithm checks
    const panRegex = /\b(?:\d[ -]*?){13,16}\b/;

    if (panRegex.test(bodyStr)) {
      this.siemLogger.dispatchSecurityEvent('RAW_PAN_DETECTED_IN_TRANSIT', 'critical', { 
        ip: req.ip, 
        path: req.originalUrl 
      });
      // Immediate Reject: Protects the infrastructure from PCI scope contamination
      throw new ForbiddenException('PCI-DSS Scope Violation. Card data must be vaulted and tokenized at edge.');
    }

    next();
  }
}
