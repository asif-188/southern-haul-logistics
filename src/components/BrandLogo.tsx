"use client";

import React from "react";

export function SouthernHaulIcon({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#ffffff" stroke="#eae4d3" strokeWidth="2" />
      {/* Truck cab front profile */}
      <path
        d="M15 41V25l9-11h14c1.5 0 2.5 1 2.5 2.5V41H34"
        fill="none"
        stroke="#7c2d12"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19 25h9v-7.5l-5.5.5-3.5 7z"
        fill="none"
        stroke="#7c2d12"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="27" cy="43" r="6" fill="#ffffff" stroke="#7c2d12" strokeWidth="3" />
      <circle cx="27" cy="43" r="2.2" fill="#7c2d12" />
      {/* Curving road + pin */}
      <path
        d="M36 49c6-2 10-4 13-7"
        fill="none"
        stroke="#18181b"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M50 32c-3.3 0-6 2.6-6 5.8 0 4.2 6 10.2 6 10.2s6-6 6-10.2c0-3.2-2.7-5.8-6-5.8z"
        fill="#eab308"
      />
      <circle cx="50" cy="37.8" r="2" fill="#ffffff" />
    </svg>
  );
}

export function SouthernHaulBrandLogo({
  variant = "light",
  className = "h-10 sm:h-12 w-auto",
}: {
  variant?: "light" | "dark";
  className?: string;
}) {
  const isDark = variant === "dark";
  const strokeTruck = isDark ? "#fed7aa" : "#6d291a";
  const textMain = isDark ? "#ffffff" : "#18181b";
  const textSub = isDark ? "#fde68a" : "#7c2d12";
  const textTag = isDark ? "#cbd5e1" : "#27272a";
  const roadFill = isDark ? "#09090b" : "#1c1917";
  const roadStroke = isDark ? "#52525b" : "none";
  const pinCutout = isDark ? "#18181b" : "#ffffff";

  return (
    <svg
      viewBox="0 0 365 106"
      className={className}
      role="img"
      aria-label="Southern Haul Logistics — We Level Up Your Delivery"
    >
      {/* Left Truck Cab Sketch */}
      <g
        fill="none"
        stroke={strokeTruck}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Cab Outer Body */}
        <path
          d="M17 64V44c0-3 1.2-6 3.2-8.5L32 20c2.2-2.8 5-4 8.5-4H54c2.8 0 4.5 1.8 4.5 4.5V64h-9"
          strokeWidth="3.2"
        />
        {/* Windshield */}
        <path
          d="M23 41l10-14c1.2-1.5 2.6-2 4.5-2H43v16H23z"
          strokeWidth="2.4"
        />
        {/* Side Window & Door Panel */}
        <path d="M47 25h6.5v16H47z" strokeWidth="2.2" />
        <path d="M46 47h6" strokeWidth="2.4" />
        {/* Side Mirror */}
        <rect x="11" y="34" width="4.5" height="10" rx="1.8" strokeWidth="2.2" />
        {/* Front Headlight / Grille Accent */}
        <path d="M17 51h5c1.5 0 2.5 1 2.5 2.5V59H17" strokeWidth="2.2" />
        {/* Bottom Bumper & Chassis Step */}
        <path d="M16 64h10M15 69h11" strokeWidth="2.5" />
        {/* Wheel Arch & Tyre */}
        <path d="M27 66a14.5 14.5 0 0 1 27 0" strokeWidth="2.5" />
        <circle cx="40.5" cy="70" r="11.5" fill={isDark ? "#18181b" : "#ffffff"} strokeWidth="3.5" />
        <circle cx="40.5" cy="70" r="5" strokeWidth="2.3" />
      </g>

      {/* Primary Wordmark: SOUTHERN */}
      <text
        x="63"
        y="40"
        fill={textMain}
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="900"
        fontSize="36"
        letterSpacing="1.8"
      >
        SOUTHERN
      </text>

      {/* Secondary Serif Title: Haul Logistics */}
      <text
        x="65"
        y="63"
        fill={textSub}
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="600"
        fontSize="21.5"
        letterSpacing="0.2"
      >
        Haul Logistics
      </text>

      {/* Tagline: WE LEVEL UP YOUR DELIVERY */}
      <text
        x="66"
        y="79"
        fill={textTag}
        fontFamily="Arial, Helvetica, sans-serif"
        fontWeight="800"
        fontSize="8.8"
        letterSpacing="1.05"
      >
        WE LEVEL UP YOUR DELIVERY
      </text>

      {/* Winding S-Curve Highway Road (starts cleanly right of "Haul Logistics" & tagline) */}
      <path
        d="M262 46h46c-30 8-35 22-3 32 15 5 29 7 42 7v6c-19 1-46-2-66-10-25-10-23-27-19-35z"
        fill={roadFill}
        stroke={roadStroke}
        strokeWidth={isDark ? "1" : "0"}
      />
      {/* Yellow Dashed Center Road Markings */}
      <path
        d="M284 47c-18 8-19 22 8 32 13 5 29 7 46 8"
        fill="none"
        stroke="#eab308"
        strokeWidth="2.1"
        strokeDasharray="6 4.5"
        strokeLinecap="round"
      />

      {/* Golden-Yellow Location Pin at End of Road */}
      <g transform="translate(326, 56)">
        <path
          d="M15 0C6.7 0 0 6.6 0 14.8c0 10.6 15 24.2 15 24.2s15-13.6 15-24.2C30 6.6 23.3 0 15 0z"
          fill="#eab308"
          stroke={isDark ? "#fef08a" : "#ca8a04"}
          strokeWidth="1"
        />
        <circle cx="15" cy="14" r="5.5" fill={pinCutout} />
      </g>
    </svg>
  );
}
