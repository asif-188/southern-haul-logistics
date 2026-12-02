import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Track Your Shipment | Southern Haul Logistics",
  description:
    "Track your Southern Haul Logistics consignment live using LR Number, Trip ID, or Public Tracking Reference. View shipment milestones and download Proof of Delivery (POD).",
};

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
