type Severity = "INFO" | "WARNING" | "ERROR";

/**
 * Writes one log line as JSON. Cloud Run turns `severity` and `message`
 * into structured log fields.
 */
export function log(
  severity: Severity,
  message: string,
  fields: Record<string, unknown> = {},
): void {
  const line = JSON.stringify({ severity, message, ...fields });
  if (severity === "ERROR") {
    console.error(line);
  } else {
    console.log(line);
  }
}
