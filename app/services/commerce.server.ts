import { DEFAULT_BUSINESS_PROFILE } from "~/config/commerce";
import { getServerEnv } from "~/config/env.server";
import type { BusinessProfile } from "~/types/commerce";

/**
 * Returns the business profile merged with environment overrides.
 */
export function getBusinessProfile(): BusinessProfile {
  const env = getServerEnv();
  return {
    ...DEFAULT_BUSINESS_PROFILE,
    name: env.COMMERCE_NAME,
    description: env.COMMERCE_DESCRIPTION,
    email: env.COMMERCE_EMAIL,
    phone: env.COMMERCE_PHONE,
    address: env.COMMERCE_ADDRESS,
  };
}
