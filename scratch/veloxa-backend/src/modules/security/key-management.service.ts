import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * Enterprise Architecture:
 * This service abstracts Cloud HSM (Hardware Security Module) bindings.
 * In AWS, this would interface with AWS KMS. 
 * In agnostic setups, it intercepts HashiCorp Vault.
 */
@Injectable()
export class KeyManagementService {
  private readonly logger = new Logger(KeyManagementService.name);
  
  // In production, this master key stays strictly inside the vault/env boundary
  private readonly IN_MEMORY_VAULT_KEY = Buffer.from(process.env.ENCRYPTION_MASTER_KEY || '01234567890123456789012345678901', 'utf-8');

  async encryptPii(plainText: string): Promise<{ ciphertext: string; iv: string; keyId: string }> {
    try {
      // 1. Generate unique initialization vector for AES-256-GCM
      const iv = crypto.randomBytes(16);
      
      // 2. Encrypt
      const cipher = crypto.createCipheriv('aes-256-gcm', this.IN_MEMORY_VAULT_KEY, iv);
      let encrypted = cipher.update(plainText, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      const authTag = cipher.getAuthTag().toString('hex');

      return {
        ciphertext: `${encrypted}:${authTag}`,
        iv: iv.toString('hex'),
        // Simulating AWS KMS Key ID alias
        keyId: 'alias/veloxa-production-key-v1'
      };
    } catch (e) {
      this.logger.error('Failed to encrypt critical payload payload', e.stack);
      throw new InternalServerErrorException('KMS Encryption Error');
    }
  }

  async decryptPii(ciphertextWithTag: string, ivHex: string): Promise<string> {
    try {
      const [encrypted, authTag] = ciphertextWithTag.split(':');
      const iv = Buffer.from(ivHex, 'hex');
      
      const decipher = crypto.createDecipheriv('aes-256-gcm', this.IN_MEMORY_VAULT_KEY, iv);
      decipher.setAuthTag(Buffer.from(authTag, 'hex'));
      
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (e) {
      this.logger.error('Failed to decrypt critical payload', e.stack);
      throw new InternalServerErrorException('KMS Decryption Error');
    }
  }
}
