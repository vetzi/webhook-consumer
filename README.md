# Webhook Consumer Example

A reference implementation demonstrating how to consume webhooks from the API using a [Hono](https://hono.dev/) web server. This example shows best practices for handling webhook events, verifying signatures, and processing document completion notifications.

## Overview

This project provides a complete example of:
- Setting up a webhook endpoint to receive events from the API
- Verifying webhook signatures using HMAC-SHA256 to ensure authenticity
- Handling different webhook event types (document completed/failed)
- Processing document processing results with multiple sections

## Quick Start

### Prerequisites
- [Bun](https://bun.sh/) runtime installed

### Installation

```sh
bun install
```

### Running the Server

```sh
bun run dev
```

The webhook server will start on `http://localhost:4321` and expose the `/webhook` endpoint at `http://localhost:4321/webhook`.

## How Webhooks Work

### 1. Configuration
First, configure your webhook endpoint in your API settings:
- Set the webhook URL to your server's `/webhook` endpoint (e.g., `https://yourdomain.com/webhook`)
- Configure a webhook secret - this is used to verify that incoming webhooks are legitimate

### 2. Webhook Verification
When the API sends a webhook, it includes an `x-webhook-signature` header with the format:
```
x-webhook-signature: sha256=hex_encoded_hmac_signature
```

The HMAC is computed using:
- **Algorithm**: SHA256
- **Secret**: Your configured webhook secret
- **Data**: The JSON payload as a string

Your server should verify the signature before processing the event to ensure:
- The webhook came from the API (authenticity)
- The payload hasn't been tampered with (integrity)

### 3. Event Processing
Once the signature is verified, process the event based on its `type`:
- `api.document.completed`: Document processing finished successfully
- `api.document.failed`: Document processing encountered an error

## Webhook Payload Structure

```typescript
{
  // Unique identifier for this webhook event
  id: string;

  // Event type: "api.document.completed" or "api.document.failed"
  type: "api.document.completed" | "api.document.failed";

  // Unix timestamp (milliseconds) when the event was created
  created: number;

  // Processing results
  data: {
    // The consultation ID this document is associated with
    consultationID: string;

    // Patient status/summary section
    status: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;        // The generated content
      error?: string;         // Error message if status is "error"
    };

    // Patient history/anamnesis section
    anamnesis: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };

    // Post-visit discharge/care instructions section
    dischargeInstructions: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };

    // Structured template document section
    templateDocument: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };
  };
}
```

## Implementation Details

### Signature Verification

The server uses timing-safe HMAC comparison to prevent timing attacks:

```typescript
// Server verifies the signature like this:
const expectedSignature = createHmac("sha256", secret)
  .update(JSON.stringify(payload))
  .digest("hex");

// Uses timing-safe comparison (takes same time regardless of where mismatch is)
timingSafeEqual(
  Buffer.from(receivedSignature, "hex"),
  Buffer.from(expectedSignature, "hex")
);
```

### Response Codes

- **200 OK**: Webhook received and processed successfully
- **400 Bad Request**: Missing signature header
- **403 Forbidden**: Invalid or tampered signature

## Security Considerations

1. **Always verify signatures** - Never process webhooks without verifying the signature first
2. **Use environment variables** - Store the webhook secret in `process.env.WEBHOOK_SECRET`, not in code
3. **Handle errors gracefully** - Log errors but always respond with 200 to prevent webhook retries
4. **Idempotency** - Design your event handlers to be idempotent in case webhooks are delivered multiple times
5. **Timeouts** - Keep webhook handlers fast; offload heavy processing to background jobs
6. **Logging** - Log all webhook events including received timestamp, ID, and result for debugging

## Testing Webhooks Locally

### Manual testing with cURL

```bash
# Generate a test signature
SECRET="supersecret"
PAYLOAD='{"id":"test123","type":"api.document.completed","created":1704067200000,"data":{"consultationID":"cons123","status":{"status":"completed","content":"Patient is stable"},"anamnesis":{"status":"completed","content":"History of hypertension"},"dischargeInstructions":{"status":"completed","content":"Take medication daily"},"templateDocument":{"status":"completed","content":"Template data"}}}'

# Generate HMAC (on macOS, use `openssl dgst -sha256 -mac HMAC -macopt key:$SECRET`)
SIGNATURE=$(echo -n "$PAYLOAD" | openssl dgst -sha256 -mac HMAC -macopt key:"$SECRET" | awk '{print $NF}')

# Send the webhook
curl -X POST http://localhost:4321/webhook \
  -H "Content-Type: application/json" \
  -H "x-webhook-signature: sha256=$SIGNATURE" \
  -d "$PAYLOAD"
```
