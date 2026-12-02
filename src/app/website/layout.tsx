import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Southern Haul Logistics — We Level Up Your Delivery | Road Transport & Shipment Tracking",
  description:
    "Southern Haul Logistics provides Full Truck Load, Part Load, Industrial & Dedicated Fleet road transport from Gummidipoondi, Chennai across India with live LR/Trip tracking and verified POD.",
  keywords: [
    "Southern Haul Logistics",
    "Chennai Transport",
    "Gummidipoondi Logistics",
    "FTL Part Load Transport India",
    "LR Shipment Tracking",
  ],
};

export default function WebsiteLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
