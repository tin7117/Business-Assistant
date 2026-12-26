/**
 * Deterministic next-topic suggestions.
 *
 * The model must never invent a follow-up topic: the Role prompt already
 * forbids specific-topic suggestions, yet the model still offered tuition
 * information that does not exist in Knowledge. So suggestions are decided
 * here, server-side, from verified-Knowledge topic availability in the
 * active scope — never from the model's own guess about what exists.
 *
 * Rules (owner-set): keep suggestions only when accurate and truly
 * valuable, not after every answer, and never in a way that feels like
 * leading the customer. Concretely:
 * - any specific-topic suggestion the model appended itself is stripped;
 * - the server appends at most one templated suggestion, only after a
 *   complete evidenced answer, only for a related topic that is verified
 *   available in scope, never repeated, never after fallback / handoff /
 *   clarification, and at most once per {@link SUGGESTION_MIN_TURN_GAP}
 *   assistant turns.
 */

export interface SuggestionTopic {
  id: string;
  /** Customer-facing label used in the templated suggestion sentence. */
  label: string;
  /** Normalized keyword phrases that identify this topic in text. */
  keywords: string[];
  /** Topics worth offering after this one, in priority order. */
  related: string[];
}

export const SUGGESTION_TOPICS: SuggestionTopic[] = [
  {
    id: 'curriculum',
    label: 'chương trình học',
    keywords: ['chuong trinh hoc', 'chuong trinh', 'giao trinh', 'montessori', 'phuong phap hoc', 'hoc gi'],
    related: ['meals', 'extracurricular', 'tuition', 'admission_process'],
  },
  {
    id: 'tuition',
    label: 'học phí',
    keywords: ['hoc phi', 'chi phi', 'gia hoc', 'muc phi', 'dong phi'],
    related: ['admission_process', 'campus_visit'],
  },
  {
    id: 'admission_process',
    label: 'quy trình đăng ký và nhập học',
    keywords: ['quy trinh', 'dang ky', 'nhap hoc', 'thu tuc', 'ho so', 'tuyen sinh'],
    related: ['campus_visit', 'tuition'],
  },
  {
    id: 'campus_visit',
    label: 'việc tham quan cơ sở',
    keywords: ['tham quan', 'den xem truong', 'hen lich', 'dat lich', 'tour'],
    related: ['admission_process'],
  },
  {
    id: 'meals',
    label: 'chế độ ăn uống của bé',
    keywords: ['an uong', 'thuc don', 'bua an', 'dinh duong', 'sua'],
    related: ['health_safety', 'curriculum'],
  },
  {
    id: 'extracurricular',
    label: 'các hoạt động ngoại khóa',
    keywords: ['ngoai khoa', 'hoat dong', 'van dong', 'am nhac', 'the chat'],
    related: ['curriculum', 'meals'],
  },
  {
    id: 'health_safety',
    label: 'chăm sóc sức khỏe và an toàn cho bé',
    keywords: ['suc khoe', 'an toan', 'y te', 'benh', 'camera'],
    related: ['meals', 'curriculum'],
  },
  {
    id: 'transport',
    label: 'dịch vụ đưa đón',
    keywords: ['dua don', 'xe dua', 'bus', 'van chuyen'],
    related: ['admission_process'],
  },
];

/** At most one server suggestion per this many assistant turns. */
export const SUGGESTION_MIN_TURN_GAP = 3;

/** Diacritic-insensitive normalization, same approach as campus matching. */
export function normalizeTopicText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function topicById(id: string): SuggestionTopic | undefined {
  return SUGGESTION_TOPICS.find((topic) => topic.id === id);
}

/** Topics mentioned in a piece of text (customer message, doc title, …). */
export function detectTopics(text: unknown): string[] {
  const normalized = ` ${normalizeTopicText(text)} `;
  return SUGGESTION_TOPICS.filter((topic) =>
    topic.keywords.some((keyword) => normalized.includes(keyword)),
  ).map((topic) => topic.id);
}

/**
 * Topic availability from verified Knowledge document metadata in scope.
 * `documents` must already be scope-filtered and verified-only by the
 * caller; a topic is available only when a verified document's title,
 * summary or curated metadata topic actually covers it. Conservative by
 * design: no verified document, no suggestion — ever.
 */
export function availableTopicsFromDocuments(
  documents: Array<{ title?: unknown; summary?: unknown; topic?: unknown }>,
): Set<string> {
  const available = new Set<string>();
  for (const doc of documents) {
    for (const id of detectTopics(`${doc.title ?? ''} ${doc.summary ?? ''} ${doc.topic ?? ''}`)) {
      available.add(id);
    }
    // Curated metadata may store the topic id or label verbatim.
    const meta = normalizeTopicText(doc.topic);
    for (const topic of SUGGESTION_TOPICS) {
      if (meta === topic.id || meta === normalizeTopicText(topic.label)) available.add(topic.id);
    }
  }
  return available;
}

/**
 * A trailing sentence in which the model offers a specific topic, e.g.
 * "Anh/Chị có muốn biết thêm về học phí không ạ?" or "Em có thể chia sẻ
 * thêm về …". The fixed human-handoff offer and clarification questions
 * (asking which campus / the child's age) are deliberately not matched.
 */
const SUGGESTION_SENTENCE =
  /(?:anh\/chi|anh|chi|quy phu huynh)?\s*(?:co muon|muon|quan tam|can em|de em|em co the|neu anh\/chi)[^.!?\n]{0,120}?(?:biet|tim hieu|nghe|chia se|tu van|gioi thieu|thong tin)[^.!?\n]*[.!?]?/iu;

function isHandoffSentence(normalized: string): boolean {
  return normalized.includes('nhan vien tu van') || normalized.includes('gap nhan vien');
}

/**
 * Remove model-appended specific-topic suggestion sentences from the tail
 * of a reply. Only trailing sentences are touched, and only when they
 * mention a known topic — the evidenced answer itself is never rewritten.
 */
export function stripModelSuggestions(reply: string): string {
  let text = String(reply ?? '').trimEnd();
  for (let round = 0; round < 3; round += 1) {
    const sentences = text.match(/[^.!?\n]+[.!?]+["”']?|[^.!?\n]+$/gu) ?? [];
    if (sentences.length < 2) break;
    const last = sentences[sentences.length - 1].trim();
    const normalized = normalizeTopicText(last);
    const mentionsTopic = detectTopics(last).length > 0;
    if (!mentionsTopic || isHandoffSentence(normalized) || !SUGGESTION_SENTENCE.test(normalized)) break;
    text = text.slice(0, text.lastIndexOf(last)).trimEnd();
  }
  return text;
}

export interface SuggestionHistory {
  /** Assistant replies already sent in this conversation, oldest first. */
  sentReplies: string[];
  /** Customer messages already received, oldest first. */
  customerMessages: string[];
}

export interface SuggestionDecision {
  reply: string;
  suggestedTopicId: string | null;
  reason: string;
}

const FALLBACK_MARKERS = [
  'chua co thong tin chinh xac',
  'chua co du thong tin',
  'nhan vien tu van khong',
];

function looksLikeFallbackOrClarification(reply: string, customerMessage: string): boolean {
  const normalized = normalizeTopicText(reply);
  if (FALLBACK_MARKERS.some((marker) => normalized.includes(marker))) return true;
  // A reply that is mostly a question back (which campus, child's age, …)
  // is a clarification turn: suggesting a topic on top would lead, not help.
  const questions = (reply.match(/\?/gu) ?? []).length;
  const sentences = (reply.match(/[.!?]+/gu) ?? []).length;
  if (questions > 0 && questions >= sentences) return true;
  // Greeting / identity / opening turns carry no evidenced topic answer.
  if (detectTopics(customerMessage).length === 0) return true;
  return false;
}

/**
 * Decide the final reply text: strip the model's own suggestion, then let
 * the server append at most one templated suggestion when every value
 * rule passes. Pure and deterministic — availability and history are
 * supplied by the caller from server-side state.
 */
export function applySuggestionPolicy(input: {
  customerMessage: string;
  reply: string;
  availableTopicIds: Set<string>;
  history: SuggestionHistory;
  /** True when this turn is a handoff offer/confirmation or silent handoff. */
  handoffTurn?: boolean;
}): SuggestionDecision {
  const stripped = stripModelSuggestions(input.reply);
  const noSuggestion = (reason: string): SuggestionDecision => ({
    reply: stripped,
    suggestedTopicId: null,
    reason,
  });

  if (input.handoffTurn) return noSuggestion('handoff_turn');
  if (!stripped) return noSuggestion('empty_reply');
  if (looksLikeFallbackOrClarification(stripped, input.customerMessage)) {
    return noSuggestion('fallback_or_clarification');
  }

  const currentTopics = detectTopics(input.customerMessage);
  const currentTopic = currentTopics[0];
  // Only suggest after a complete evidenced answer: the topic just
  // answered must itself be backed by verified Knowledge in scope. If it
  // is not, the answer was not evidence-based and nothing is suggested.
  if (!currentTopic || !input.availableTopicIds.has(currentTopic)) {
    return noSuggestion('current_topic_not_evidenced');
  }

  const previouslySuggested = new Set<string>();
  let turnsSinceSuggestion = Number.POSITIVE_INFINITY;
  input.history.sentReplies.forEach((sent, index) => {
    const topics = detectTopics(sent).filter(
      (id) => normalizeTopicText(sent).includes(`ve ${normalizeTopicText(topicById(id)?.label ?? '')}`),
    );
    if (topics.length) {
      topics.forEach((id) => previouslySuggested.add(id));
      turnsSinceSuggestion = input.history.sentReplies.length - index;
    }
  });
  if (turnsSinceSuggestion < SUGGESTION_MIN_TURN_GAP) {
    return noSuggestion('frequency_cap');
  }

  const alreadyAsked = new Set(input.history.customerMessages.flatMap((m) => detectTopics(m)));
  const candidate = (topicById(currentTopic)?.related ?? []).find(
    (id) =>
      input.availableTopicIds.has(id) &&
      !previouslySuggested.has(id) &&
      !alreadyAsked.has(id) &&
      id !== currentTopic,
  );
  if (!candidate) return noSuggestion('no_available_related_topic');

  const label = topicById(candidate)?.label ?? candidate;
  return {
    reply: `${stripped}\n\nNếu Anh/Chị quan tâm, em có thể chia sẻ thêm về ${label} ạ.`,
    suggestedTopicId: candidate,
    reason: 'suggested_available_related_topic',
  };
}
