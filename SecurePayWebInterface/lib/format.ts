export function maskAccountNumber(accountNumber: unknown): string {
  const value = String(accountNumber ?? "").replace(/[?•*]/g, "").trim();
  return value ? `•••• ${value.slice(-4)}` : "••••";
}

export function maskCardNumber(cardNumber: unknown, lastFour?: unknown): string {
  const explicitLastFour = String(lastFour ?? "").replace(/\D/g, "").slice(-4);
  const digits = String(cardNumber ?? "").replace(/\D/g, "");
  const suffix = explicitLastFour || digits.slice(-4);
  return `•••• •••• •••• ${suffix || "••••"}`;
}

export function displayKycStatus(status: unknown): "Approved" | "Rejected" | "Pending" {
  const value = String(status ?? "pending").trim().toLowerCase();
  if (value === "approved") return "Approved";
  if (value === "rejected") return "Rejected";
  return "Pending";
}
