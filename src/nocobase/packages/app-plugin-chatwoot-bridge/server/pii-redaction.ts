/** Structural PII patterns only: a phone number or an email address has a
 * reliable shape regardless of business meaning, unlike a hardcoded keyword
 * or name list. Detecting free-form personal data (names, addresses) this
 * way is unreliable and out of scope; see docs/tasks/TASK_06. */
const PHONE_PATTERN = /(?:\+84|0)(?:3|5|7|8|9)\d{8}\b/g;
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export type PiiTokenMap = Map<string, string>;

/** Replaces every detected phone number or email in `text` with a shortcode
 * (`[PHONE_1]`, `[EMAIL_1]`, ...) and returns the real value each shortcode
 * stands for. The map is meant to live only for the duration of one turn: it
 * is never persisted, so the real values never reach storage through this
 * path (the raw inbound text is already kept separately in `socialEvents`). */
export function redactPii(text: string): { redacted: string; tokens: PiiTokenMap } {
  const tokens: PiiTokenMap = new Map();
  let phoneCount = 0;
  let emailCount = 0;
  let redacted = String(text ?? '').replace(PHONE_PATTERN, (match) => {
    phoneCount += 1;
    const token = `[PHONE_${phoneCount}]`;
    tokens.set(token, match);
    return token;
  });
  redacted = redacted.replace(EMAIL_PATTERN, (match) => {
    emailCount += 1;
    const token = `[EMAIL_${emailCount}]`;
    tokens.set(token, match);
    return token;
  });
  return { redacted, tokens };
}

/** Inverse of `redactPii`: substitutes every shortcode the model echoed back
 * with its real value. A token with no entry in `tokens` (the model
 * hallucinated one) is left as-is rather than throwing, since the reply
 * still has to reach the customer. */
export function rehydratePii(text: string, tokens: PiiTokenMap): string {
  if (!tokens.size) return text;
  let result = String(text ?? '');
  for (const [token, value] of tokens) {
    result = result.split(token).join(value);
  }
  return result;
}
