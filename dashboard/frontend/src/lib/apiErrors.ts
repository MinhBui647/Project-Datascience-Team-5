/** Human-readable FastAPI string and Pydantic validation errors. */
export function apiErrorDetailMessage(detail: unknown): string | undefined {
  if (typeof detail === "string") return detail || undefined;
  if (Array.isArray(detail)) {
    const messages = detail.map(apiErrorDetailMessage).filter(Boolean);
    return messages.length > 0 ? messages.join("; ") : undefined;
  }
  if (detail !== null && typeof detail === "object") {
    const issue = detail as { msg?: unknown; message?: unknown; loc?: unknown };
    const message = apiErrorDetailMessage(issue.msg ?? issue.message);
    if (!message) return undefined;
    const location = Array.isArray(issue.loc)
      ? issue.loc.filter((part) => typeof part === "string" || typeof part === "number").join(".")
      : "";
    return location ? `${location}: ${message}` : message;
  }
  return undefined;
}
