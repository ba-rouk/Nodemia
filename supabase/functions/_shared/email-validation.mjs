const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const LOCAL_PART_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_\x60{|}~\-]+$/i;
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export function normalizeEmailAddress(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidEmailAddress(value) {
  const email = normalizeEmailAddress(value);
  if (!email || email.length > 254 || /\s/.test(email)) return false;

  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (!local || local.length > 64 || !LOCAL_PART_PATTERN.test(local)) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (!domain || domain.length > 253 || !domain.includes(".")) return false;

  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label =>
    !label || label.length > 63 || !DOMAIN_LABEL_PATTERN.test(label)
  )) return false;

  return labels[labels.length - 1].length >= 2;
}

export function normalizeLoginIdentifier(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidUsername(value) {
  return USERNAME_PATTERN.test(normalizeLoginIdentifier(value));
}

export function isValidLoginIdentifier(value) {
  const identifier = normalizeLoginIdentifier(value);
  if (!identifier) return false;
  return identifier.includes("@")
    ? isValidEmailAddress(identifier)
    : isValidUsername(identifier);
}
