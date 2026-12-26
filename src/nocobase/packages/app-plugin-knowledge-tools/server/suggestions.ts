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
 * leading the customer. Concretely (v2, owner direction):
 * - model text is NEVER cut deterministically — cutting a trailing
 *   sentence can remove real information and leave the reply incoherent;
 * - if the reply contains a specific-topic suggestion, a conditional
 *   LLM evaluation loop re-evaluates that suggestion against server-side
 *   verified availability (deterministic ground truth) and returns
 *   keep / remove / replace, with a FULL coherent revised reply for
 *   remove/replace;
 * - if the reply has no suggestion, the server may append at most one
 *   templated suggestion, only after a complete evidenced answer, only
 *   for a related topic verified available in scope, never repeated,
 *   never after fallback / handoff / clarification, and at most once
 *   per {@link SUGGESTION_MIN_TURN_GAP} assistant turns;
 * - evaluator unavailable/failing/invalid never falls back to cutting
 *   and never sends an unevaluated suggestion: a server safe reply is
 *   sent instead.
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

export interface DetectedSuggestion {
  topicIds: string[];
  sentence: string;
}

/**
 * Detect a specific-topic suggestion anywhere in the reply. Detection
 * ONLY triggers the LLM evaluation loop — it never edits the text.
 * The fixed human-handoff offer and clarification questions (which
 * campus / the child's age) are deliberately not matched.
 */
export function detectModelSuggestion(reply: string): DetectedSuggestion | null {
  const sentences = String(reply ?? '').match(/[^.!?\n]+[.!?]+["”']?|[^.!?\n]+$/gu) ?? [];
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const normalized = normalizeTopicText(sentence);
    if (isHandoffSentence(normalized)) continue;
    const topicIds = detectTopics(sentence);
    if (topicIds.length && SUGGESTION_SENTENCE.test(normalized)) {
      return { topicIds, sentence };
    }
  }
  return null;
}

export interface SuggestionEvaluationInput {
  customerMessage: string;
  reply: string;
  suggestedTopicIds: string[];
  /** Deterministic ground truth: topics with verified Knowledge in scope. */
  availableTopicIds: string[];
  /** Server policy verdicts the evaluator must respect. */
  policy: {
    evidencedAnswer: boolean;
    relatedToCurrentTopic: boolean;
    previouslySuggestedOrAsked: boolean;
    frequencyCapReached: boolean;
    fallbackOrHandoffTurn: boolean;
  };
  conversationSummary: string;
}

export interface SuggestionEvaluation {
  verdict: 'keep' | 'remove' | 'replace';
  /** Required for remove/replace: the FULL revised reply, coherent ending. */
  revisedReply?: string;
  suggestedTopicId?: string | null;
  reason?: string;
}

/** Injectable evaluator: production wiring is a native AI Employee loop. */
export type SuggestionEvaluator = (
  input: SuggestionEvaluationInput,
) => Promise<SuggestionEvaluation>;

export function buildSuggestionEvaluationPrompt(input: SuggestionEvaluationInput): string {
  return [
    'Bạn là bộ đánh giá gợi ý chủ đề tiếp theo trong câu trả lời tư vấn tuyển sinh.',
    'KHÔNG gọi bất kỳ tool nào. Chỉ trả về một JSON object duy nhất, không markdown. Giữ nguyên mọi mã thay thế dạng [PHONE_1], [EMAIL_1] nếu có.',
    '',
    `Câu hỏi của khách: ${input.customerMessage}`,
    `Bối cảnh hội thoại (tóm tắt): ${input.conversationSummary || '(không có)'}`,
    `Câu trả lời dự kiến gửi khách:\n${input.reply}`,
    `Chủ đề được gợi ý trong câu trả lời: ${input.suggestedTopicIds.join(', ')}`,
    `Chủ đề THẬT SỰ có tài liệu đã xác minh trong phạm vi cơ sở (sự thật từ server): ${input.availableTopicIds.join(', ') || '(không có)'}`,
    `Điều kiện chính sách từ server: ${JSON.stringify(input.policy)}`,
    '',
    'Quyết định:',
    '- "keep": chỉ khi chủ đề gợi ý nằm trong danh sách đã xác minh, liên quan trực tiếp, thật sự có giá trị cho khách lúc này, tự nhiên, không dẫn dắt, và mọi điều kiện chính sách đều thuận lợi.',
    '- "remove": khi chủ đề không có tài liệu đã xác minh, hoặc gợi ý không đủ giá trị / lặp / không đúng lúc. Trả revisedReply là TOÀN BỘ câu trả lời đã viết lại mạch lạc, giữ nguyên mọi thông tin đúng trong câu trả lời gốc, chỉ bỏ phần gợi ý và kết thúc tự nhiên. Tuyệt đối không cắt cụt câu, không thêm thông tin mới.',
    '- "replace": khi nên gợi ý một chủ đề khác CÓ trong danh sách đã xác minh và liên quan hơn. Trả revisedReply là toàn bộ câu trả lời viết lại mạch lạc với gợi ý mới, suggestedTopicId là chủ đề mới.',
    'JSON: {"verdict":"keep|remove|replace","revisedReply":"...","suggestedTopicId":null,"reason":"..."}',
  ].join('\n');
}

/** Parse evaluator output (raw text or object); null when invalid. */
export function parseSuggestionEvaluation(raw: unknown): SuggestionEvaluation | null {
  let value: any = raw;
  if (typeof raw === 'string') {
    const match = raw.match(/\{[\s\S]*\}/u);
    if (!match) return null;
    try { value = JSON.parse(match[0]); } catch { return null; }
  }
  if (!value || typeof value !== 'object') return null;
  if (!['keep', 'remove', 'replace'].includes(value.verdict)) return null;
  return {
    verdict: value.verdict,
    revisedReply: typeof value.revisedReply === 'string' ? value.revisedReply : undefined,
    suggestedTopicId: typeof value.suggestedTopicId === 'string' ? value.suggestedTopicId : null,
    reason: typeof value.reason === 'string' ? value.reason : undefined,
  };
}

/** Sent when a suggestion cannot be evaluated safely. Never a cut reply. */
export const SUGGESTION_SAFE_REPLY =
  'Dạ, em đã ghi nhận câu hỏi của Anh/Chị ạ. Anh/Chị có muốn gặp nhân viên tư vấn để được hỗ trợ chi tiết hơn không ạ?';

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

function suggestionHistoryState(history: SuggestionHistory) {
  const previouslySuggested = new Set<string>();
  let turnsSinceSuggestion = Number.POSITIVE_INFINITY;
  history.sentReplies.forEach((sent, index) => {
    const detected = detectModelSuggestion(sent);
    const templated = detectTopics(sent).filter((id) =>
      normalizeTopicText(sent).includes(`ve ${normalizeTopicText(topicById(id)?.label ?? '')}`),
    );
    const topics = [...new Set([...(detected?.topicIds ?? []), ...templated])];
    if (topics.length) {
      topics.forEach((id) => previouslySuggested.add(id));
      turnsSinceSuggestion = history.sentReplies.length - index;
    }
  });
  const alreadyAsked = new Set(history.customerMessages.flatMap((m) => detectTopics(m)));
  return { previouslySuggested, alreadyAsked, turnsSinceSuggestion };
}

/**
 * Decide the final reply text (v2).
 *
 * - Reply contains a specific-topic suggestion → conditional LLM
 *   evaluation loop re-evaluates THAT suggestion against verified
 *   availability + policy. keep sends the reply untouched; remove /
 *   replace sends the evaluator's FULL coherent revised reply. Model
 *   text is never cut. Evaluator missing/failing/invalid → server safe
 *   reply, never an unevaluated suggestion.
 * - Reply has no suggestion → no evaluator call; the server may append
 *   at most one templated suggestion when every value rule passes.
 */
export async function reviewSuggestionPolicy(input: {
  customerMessage: string;
  reply: string;
  availableTopicIds: Set<string>;
  history: SuggestionHistory;
  handoffTurn?: boolean;
  evaluate?: SuggestionEvaluator;
}): Promise<SuggestionDecision> {
  const reply = String(input.reply ?? '');
  const detected = detectModelSuggestion(reply);
  const currentTopics = detectTopics(input.customerMessage);
  const currentTopic = currentTopics[0];
  const evidenced = Boolean(currentTopic && input.availableTopicIds.has(currentTopic));
  const fallbackOrHandoff = Boolean(
    input.handoffTurn || looksLikeFallbackOrClarification(reply, input.customerMessage),
  );
  const { previouslySuggested, alreadyAsked, turnsSinceSuggestion } =
    suggestionHistoryState(input.history);
  const frequencyCapReached = turnsSinceSuggestion < SUGGESTION_MIN_TURN_GAP;

  if (detected) {
    const safe = (reason: string): SuggestionDecision => ({
      reply: SUGGESTION_SAFE_REPLY,
      suggestedTopicId: null,
      reason,
    });
    if (!input.evaluate) return safe('suggestion_evaluator_unavailable');
    const related = detected.topicIds.some((id) =>
      (topicById(currentTopic ?? '')?.related ?? []).includes(id),
    );
    let evaluation: SuggestionEvaluation | null = null;
    try {
      evaluation = parseSuggestionEvaluation(
        await input.evaluate({
          customerMessage: input.customerMessage,
          reply,
          suggestedTopicIds: detected.topicIds,
          availableTopicIds: [...input.availableTopicIds],
          policy: {
            evidencedAnswer: evidenced,
            relatedToCurrentTopic: related,
            previouslySuggestedOrAsked: detected.topicIds.some(
              (id) => previouslySuggested.has(id) || alreadyAsked.has(id),
            ),
            frequencyCapReached,
            fallbackOrHandoffTurn: fallbackOrHandoff,
          },
          conversationSummary: [
            ...input.history.customerMessages.slice(-3).map((m) => `Khách: ${m}`),
            ...input.history.sentReplies.slice(-2).map((m) => `Em: ${m}`),
          ].join('\n'),
        }),
      );
    } catch {
      return safe('suggestion_evaluator_failed');
    }
    if (!evaluation) return safe('suggestion_evaluator_invalid');
    if (evaluation.verdict === 'keep') {
      // Server ground truth overrides the evaluator: keep is only valid
      // when every suggested topic is verified available and policy-clean.
      const keepAllowed =
        evidenced &&
        !fallbackOrHandoff &&
        !frequencyCapReached &&
        detected.topicIds.every(
          (id) =>
            input.availableTopicIds.has(id) &&
            !previouslySuggested.has(id) &&
            !alreadyAsked.has(id),
        );
      if (!keepAllowed) return safe('suggestion_keep_rejected_by_policy');
      return {
        reply,
        suggestedTopicId: detected.topicIds[0] ?? null,
        reason: 'suggestion_kept_after_evaluation',
      };
    }
    const revised = String(evaluation.revisedReply ?? '').trim();
    if (!revised) return safe('suggestion_revised_reply_missing');
    // The revised reply must not smuggle an unevaluated suggestion back in.
    const redetected = detectModelSuggestion(revised);
    if (evaluation.verdict === 'remove' && redetected) {
      return safe('suggestion_remove_still_contains_suggestion');
    }
    if (evaluation.verdict === 'replace') {
      const replacement = evaluation.suggestedTopicId;
      if (
        !replacement ||
        !input.availableTopicIds.has(replacement) ||
        previouslySuggested.has(replacement) ||
        alreadyAsked.has(replacement) ||
        frequencyCapReached ||
        fallbackOrHandoff ||
        (redetected && redetected.topicIds.some((id) => id !== replacement))
      ) {
        return safe('suggestion_replace_rejected_by_policy');
      }
      return { reply: revised, suggestedTopicId: replacement, reason: 'suggestion_replaced_after_evaluation' };
    }
    return { reply: revised, suggestedTopicId: null, reason: 'suggestion_removed_after_evaluation' };
  }

  const noSuggestion = (reason: string): SuggestionDecision => ({
    reply,
    suggestedTopicId: null,
    reason,
  });
  if (input.handoffTurn) return noSuggestion('handoff_turn');
  if (!reply.trim()) return noSuggestion('empty_reply');
  if (fallbackOrHandoff) return noSuggestion('fallback_or_clarification');
  if (!evidenced || !currentTopic) return noSuggestion('current_topic_not_evidenced');
  if (frequencyCapReached) return noSuggestion('frequency_cap');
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
    reply: `${reply.trimEnd()}\n\nNếu Anh/Chị quan tâm, em có thể chia sẻ thêm về ${label} ạ.`,
    suggestedTopicId: candidate,
    reason: 'suggested_available_related_topic',
  };
}
