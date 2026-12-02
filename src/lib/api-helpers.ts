import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError || err instanceof ApiError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => `${i.path.join(".") || "field"}: ${i.message}`).join("; ");
    return NextResponse.json({ error: `Validation error: ${details}` }, { status: 400 });
  }

  const pgErr = err as { code?: string; detail?: string; message?: string };
  if (pgErr?.code === "23505") {
    return NextResponse.json(
      { error: `Duplicate record conflict: ${pgErr.detail || pgErr.message}` },
      { status: 409 }
    );
  }
  if (pgErr?.code === "23503") {
    return NextResponse.json(
      { error: "Cannot complete action because referenced records exist or are missing." },
      { status: 409 }
    );
  }

  console.error("API Error:", err);
  return NextResponse.json(
    { error: pgErr?.message || "Internal server error" },
    { status: 500 }
  );
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIsoDate(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
