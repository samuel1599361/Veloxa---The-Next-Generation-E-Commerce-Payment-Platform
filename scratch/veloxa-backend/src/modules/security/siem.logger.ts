import { Injectable, LoggerService } from '@nestjs/common';

/**
 * Enterprise Architecture: SIEM/SOC Standard Logger
 * Implements the Elastic Common Schema (ECS), guaranteeing that 
 * Datadog, Splunk, CloudWatch, and ELK stack ingesters can easily map these fields 
 * into dashboards for SOC compliance reporting.
 */
@Injectable()
export class SiemLogger implements LoggerService {

  private formatEcs(level: string, message: string, meta?: any) {
    const ecsPayload = {
      '@timestamp': new Date().toISOString(),
      'log.level': level,
      message,
      'service.name': 'veloxa-backend',
      'service.environment': process.env.NODE_ENV || 'production',
      ...meta,
    };
    
    // Output blind structured JSON for external Daemon collectors
    console.log(JSON.stringify(ecsPayload));
  }

  log(message: string, context?: string) {
    this.formatEcs('info', message, { 'log.logger': context });
  }

  error(message: string, trace?: string, context?: string) {
    this.formatEcs('error', message, { 'log.logger': context, 'error.stack_trace': trace });
  }

  warn(message: string, context?: string) {
    this.formatEcs('warn', message, { 'log.logger': context });
  }

  /**
   * SOC specific dispatch for critical security events
   */
  dispatchSecurityEvent(eventType: string, severity: 'medium' | 'high' | 'critical', details: any) {
    this.formatEcs('error', `SECURITY INCIDENT: ${eventType}`, {
      'event.category': ['security', 'threat'],
      'event.type': eventType,
      'event.severity': severity === 'critical' ? 3 : severity === 'high' ? 2 : 1,
      ...details
    });
  }
}
