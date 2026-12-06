import type { BusinessProfile } from "~/types/commerce";

/**
 * Default business profile used across the About Commerce module and receipts.
 * Reads overrides from server environment when called on the server.
 */
export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  name: "Apex Commerce Enterprises",
  tagline: "Unified Inventory, Sales & Operations Platform",
  description:
    "A modern retail and wholesale commerce management operation specializing in electronics, office equipment, and everyday consumer essentials with real-time inventory control.",
  email: "contact@apexcommerce.local",
  phone: "+251-11-555-0190",
  website: "https://apexcommerce.local",
  address: "Bole Sub-City, Woreda 03, Addis Ababa, Ethiopia",
  operatingHours: "Monday – Saturday, 08:30 AM – 07:30 PM",
  taxId: "TIN-0048291042",
  currency: "USD",
};
