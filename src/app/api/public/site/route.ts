import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { companySettings } from "@/db/schema";

export async function GET() {
  try {
    const db = await getDb();
    const [settings] = await db
      .select({
        companyName: companySettings.companyName,
        tagline: companySettings.tagline,
        address: companySettings.address,
        landmark: companySettings.landmark,
        city: companySettings.city,
        state: companySettings.state,
        pinCode: companySettings.pinCode,
        phone: companySettings.phone,
        email: companySettings.email,
        contactPerson: companySettings.contactPerson,
        contactDesignation: companySettings.contactDesignation,
        whatsappNumber: companySettings.whatsappNumber,
        googleMapsUrl: companySettings.googleMapsUrl,
        websiteHeroHeadline: companySettings.websiteHeroHeadline,
        websiteHeroSubheadline: companySettings.websiteHeroSubheadline,
        websiteAboutText: companySettings.websiteAboutText,
        websiteWhyChooseText: companySettings.websiteWhyChooseText,
      })
      .from(companySettings)
      .where(eq(companySettings.id, 1))
      .limit(1);

    return NextResponse.json({
      site: settings ?? {
        companyName: "Southern Haul Logistics",
        tagline: "We Level Up Your Delivery",
        address: "Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi",
        landmark: "Opposite To Aachi Masala Company",
        city: "Chennai",
        state: "Tamil Nadu",
        pinCode: "601201",
        phone: "9940414444, 9176169001",
        email: "operationsshlogistics@gmail.com",
        contactPerson: "Bharathi",
        contactDesignation: "Operation Manager",
        whatsappNumber: "919940414444",
        googleMapsUrl:
          "https://www.google.com/maps/search/?api=1&query=Plot+No+1016+North+Sipcot+Road+TNHB+Pappankuppam+Gummidipoondi+Chennai+601201",
        websiteHeroHeadline: "We Level Up Your Delivery.",
        websiteHeroSubheadline:
          "Reliable Full Truck Load, Part Load, Industrial & Dedicated Fleet road transport across India from Gummidipoondi, Chennai — with live shipment tracking and verified POD.",
        websiteAboutText:
          "Southern Haul Logistics is a Chennai-based road transport and freight management partner delivering industrial, commercial, and dedicated fleet cargo across India.",
        websiteWhyChooseText:
          "Real-time ERP-synced LR & Trip tracking\nDirect fleet & verified partner truck network\nDedicated Operation Manager support\nSafe handling for industrial & commercial freight\nAuthorized digital POD access on delivery",
      },
    });
  } catch (err) {
    console.error("GET /api/public/site error:", err);
    return NextResponse.json({ error: "Unable to load website details" }, { status: 500 });
  }
}
