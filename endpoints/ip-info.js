import { appConfig } from "../configs/app.config.js";
import { getCached } from "../helpers/local-cache.helper.js";

const cacheKey = "client-ip-info";

export async function fetchClientIpInfo() {
  const response = await fetch(
    `https://api.ipregistry.co/?key=${appConfig.ipRegistryKey}`
  );
  const ipInfo = await response.json();

  // throw, so getCached doesn't keep an error like TOO_MANY_REQUESTS for a day
  if (!response.ok || !ipInfo?.location) {
    throw new Error(`ipregistry: ${ipInfo?.code ?? response.status}`);
  }

  return ipInfo;
}

// Country and ip are nice to have: never throws, null when ipregistry is down or rate limited.
export async function getClientIpInfo() {
  try {
    const ipInfo = await getCached({ fn: fetchClientIpInfo, cacheKey });
    if (ipInfo?.location) return ipInfo;

    // an error response cached by an older version
    localStorage.removeItem(cacheKey);
  } catch (error) {
    console.warn("no ip info", error);
  }
  return null;
}

export function getIpCountryCode(ipInfo) {
  return ipInfo?.location?.country?.code ?? null;
}
