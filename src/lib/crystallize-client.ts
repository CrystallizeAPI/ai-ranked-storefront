import { createClient } from "@crystallize/js-api-client";

const TENANT = "furnitut";

export function getCrystallizeClient() {
  return createClient({
    tenantIdentifier: TENANT,
    accessTokenId: process.env.CRYSTALLIZE_ACCESS_TOKEN_ID!,
    accessTokenSecret: process.env.CRYSTALLIZE_ACCESS_TOKEN_SECRET!,
  });
}

// The js-api-client only exposes shopCartApi (hardcoded to /cart).
// For order creation we need to hit the /order endpoint with the same auth flow.
// We use a single shared token for both /cart and /order during checkout
// to avoid cross-token visibility issues.
let shopApiToken: string | null = null;
let tokenExpiry = 0;

async function getShopApiToken(): Promise<string> {
  if (shopApiToken && Date.now() < tokenExpiry - 5 * 60 * 1000) {
    return shopApiToken;
  }
  const res = await fetch(
    `https://shop-api.crystallize.com/@${TENANT}/auth/token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Crystallize-Access-Token-Id": process.env.CRYSTALLIZE_ACCESS_TOKEN_ID!,
        "X-Crystallize-Access-Token-Secret": process.env.CRYSTALLIZE_ACCESS_TOKEN_SECRET!,
      },
      body: JSON.stringify({
        scopes: ["cart", "order"],
        expiresIn: 3600 * 12,
      }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Shop API token error ${res.status}: ${text}`);
  }
  const data = await res.json();
  if (data.success !== true) {
    throw new Error(`Shop API token failed: ${data.error}`);
  }
  shopApiToken = data.token;
  tokenExpiry = Date.now() + 3600 * 12 * 1000;
  return shopApiToken!;
}

async function shopApiFetch(path: "cart" | "order", query: string, variables: Record<string, unknown> = {}) {
  const token = await getShopApiToken();
  const res = await fetch(
    `https://shop-api.crystallize.com/@${TENANT}/${path}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query, variables }),
    }
  );
  if (!res.ok) throw new Error(`Shop API /${path} error: ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) {
    console.error(`Shop API /${path} full response:`, JSON.stringify(json, null, 2));
    throw new Error(`Shop API /${path}: ${json.errors.map((e: any) => e.message).join(", ")}`);
  }
  return json.data;
}

export async function shopCartApiFetch(query: string, variables: Record<string, unknown> = {}) {
  return shopApiFetch("cart", query, variables);
}

export async function shopOrderApi(query: string, variables: Record<string, unknown> = {}) {
  return shopApiFetch("order", query, variables);
}
