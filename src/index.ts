import { Hono } from "hono";

import { createHmac, timingSafeEqual } from "crypto";

/**
 * Webhook secret key that must match the secret configured in your API key settings.
 * In production, this should be loaded from environment variables (e.g., process.env.WEBHOOK_SECRET)
 * to keep sensitive values out of source code.
 */
const WEBHOOK_EXAMPLE_SECRET = "supersecret";

const app = new Hono();

/**
 * Structure of the webhook payload sent by the API.
 * Webhooks are triggered when a document processing job completes or fails.
 */
interface Payload {
  /** Unique identifier for this webhook event */
  id: string;

  /** Event type indicating whether the document processing succeeded or failed */
  type: "api.document.completed" | "api.document.failed";

  /** Unix timestamp (milliseconds) when the event was created */
  created: number;

  /** Document processing results containing multiple sections */
  data: {
    /** The consultation ID associated with the document */
    consultationID: string;

    /** Patient status/summary section */
    status: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };

    /** Patient history/anamnesis section */
    anamnesis: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };

    /** Post-visit discharge/care instructions section */
    dischargeInstructions: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };

    /** Structured template document section */
    templateDocument: {
      status: "generating" | "completed" | "not_found" | "error";
      content: string;
      error?: string;
    };
  };
}

/**
 * Verifies the webhook signature to ensure the request came from the API.
 * Uses HMAC with timing-safe comparison to prevent timing attacks.
 *
 * @param algorithm - HMAC algorithm (typically "sha256")
 * @param payload - The raw JSON payload as a string
 * @param signature - The signature from the x-webhook-signature header (hex-encoded)
 * @param secret - The webhook secret key
 * @returns true if the signature is valid, false otherwise
 */
const verifySignature = ({
  algorithm,
  payload,
  signature,
  secret,
}: {
  algorithm: string;
  payload: string;
  signature: string;
  secret: string;
}) => {
  // Generate the expected signature using HMAC
  const expectedSignature = createHmac(algorithm, secret)
    .update(payload)
    .digest("hex");

  try {
    // First check: signatures must have the same length (quick sanity check)
    if (signature.length !== expectedSignature.length) {
      return false;
    }
    // Second check: use timing-safe comparison to prevent timing attacks
    // This comparison takes the same amount of time regardless of where the mismatch occurs
    return timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(expectedSignature, "hex"),
    );
  } catch {
    // If any error occurs (e.g., invalid hex), the signature is invalid
    return false;
  }
};

/**
 * Webhook endpoint handler
 * POST /webhook
 *
 * Receives webhook events from the API, verifies the signature, and processes the event.
 * The signature is verified using HMAC-SHA256 to ensure authenticity.
 */
app.post("/webhook", async (c) => {
  // Parse the request body as JSON
  const payload = (await c.req.json()) as Payload;

  // Extract the signature header in format: "algorithm=signature"
  const signatureHeader = c.req.header("x-webhook-signature");

  if (!signatureHeader) {
    console.log("Missing signature");
    return c.text("Missing signature", 400);
  }

  // Parse the algorithm and signature from the header
  // Format: "sha256=abcd1234..."
  const [algorithm, signature] = signatureHeader.split("=");

  // Verify the webhook signature to ensure it came from our API
  const isValid = verifySignature({
    algorithm,
    payload: JSON.stringify(payload),
    signature,
    secret: WEBHOOK_EXAMPLE_SECRET,
  });

  if (!isValid) {
    console.log("Invalid signature");
    return c.text("Invalid signature", 403);
  }

  // Process the webhook event based on its type
  switch (payload.type) {
    case "api.document.completed":
      // Document processing completed successfully
      // TODO: Store the processed document results in your database
      // TODO: Trigger any downstream processes (e.g., notifications, analytics)
      console.log("Document completed, do something");
      break;
    case "api.document.failed":
      // Document processing failed
      // TODO: Log the error details to your error tracking system
      // TODO: Notify the user or trigger a retry mechanism
      console.log("Document failed, do something");
      break;
  }

  // Respond with 200 to acknowledge receipt of the webhook
  return c.text("Webhook received");
});

export default {
  port: 4321,
  fetch: app.fetch,
};
