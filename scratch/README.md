# Veloxa - Next-Gen Commerce Platform

Veloxa is an enterprise-grade payment and commerce infrastructure architected for global markets (US, UK, Africa). This prototype codebase demonstrates the core foundations of the platform, combining Shopify-like merchant tools with Stripe-level payment orchestration.

## Features Included

### 1. Frontend UX Prototype (React)
A zero-config, ultra-fast frontend UI.
- Dark-themed marketing landing page.
- Comprehensive Merchant Dashboard with dynamic stat cards and real-time transaction mocks.

### 2. Backend Orchestration (NestJS Core)
- **Double-Entry Ledger:** Guaranteed immutable accounting paths matching Wallet DB fields.
- **Failover Payment Gateway:** Logic intercepting Gateway timeouts to instantly route to alternate payment providers.
- **Compliance & Security Engine:** Contains PCI-DSS interception DLP Middleware, SIEM SOC Elastic Schema Logging, WORM Regulatory Audit bindings, and robust KYC verification tracking models.

## How to Deploy

### Deploying the Frontend (Netlify Drop)
1. Navigate to [app.netlify.com/drop](https://app.netlify.com/drop)
2. Drag and drop the `veloxa` directory directly into your browser window.
3. Your landing page and dashboard will be live online globally in less than 3 seconds!

### Uploading to GitHub
Because this environment is isolated, you can upload this code via the Web Interface:
1. Go to target repository on Github.com -> `Add file` -> `Upload files`.
2. Drag the contents of both `veloxa` and `veloxa-backend` into the repo to secure the codebase.
