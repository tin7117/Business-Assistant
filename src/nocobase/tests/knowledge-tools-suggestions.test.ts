import { describe, expect, it, vi } from 'vitest';
import {
  availableTopicsFromDocuments,
  detectModelSuggestion,
  reviewSuggestionPolicy,
  SUGGESTION_SAFE_REPLY,
} from '../packages/app-plugin-knowledge-tools/server/suggestions';
import * as publicServerEntry from '../packages/app-plugin-knowledge-tools/server/index';

const CURRICULUM_ANSWER =
  'Dạ, chương trình học của bé tập trung vào vận động, ngôn ngữ và kỹ năng tự lập theo độ tuổi ạ.';
const MODEL_TUITION_SUGGESTION =
  ' Anh/Chị có muốn biết thêm về học phí của cơ sở không ạ?';
const EMPTY_HISTORY = { sentReplies: [], customerMessages: [] };

describe('suggestion review: public entry', () => {
  it('re-exports applySuggestionReview for execute.ts', () => {
    expect(typeof (publicServerEntry as any).applySuggestionReview).toBe('function');
    expect(typeof (publicServerEntry as any).buildSuggestionEvaluationPrompt).toBe('function');
  });
});

describe('suggestion review: availability', () => {
  it('derives topics only from verified document metadata supplied by caller', () => {
    const available = availableTopicsFromDocuments([
      { title: 'Chương trình học mầm non', summary: 'Giáo trình theo độ tuổi' },
      { title: 'Thực đơn tuần', summary: 'Chế độ ăn uống', topic: 'meals' },
    ]);
    expect(available.has('curriculum')).toBe(true);
    expect(available.has('meals')).toBe(true);
    expect(available.has('tuition')).toBe(false);
  });

  it('detector triggers evaluation only; handoff offer is not a suggestion', () => {
    expect(detectModelSuggestion(CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION)?.topicIds).toContain('tuition');
    expect(detectModelSuggestion(CURRICULUM_ANSWER)).toBeNull();
    expect(
      detectModelSuggestion('Dạ em chưa có thông tin ạ. Anh/Chị có muốn gặp nhân viên tư vấn không ạ?'),
    ).toBeNull();
  });
});

describe('suggestion review: LLM evaluation loop', () => {
  it('tuition unavailable: evaluator removes it with a FULL coherent reply, never a cut', async () => {
    const revised = `${CURRICULUM_ANSWER} Anh/Chị cần em hỗ trợ thêm thông tin nào về chương trình học không ạ?`;
    const evaluate = vi.fn(async () => ({ verdict: 'remove' as const, revisedReply: revised }));
    const result = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply: CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION,
      availableTopicIds: new Set(['curriculum']),
      history: EMPTY_HISTORY,
      evaluate,
    });
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(evaluate.mock.calls[0][0].availableTopicIds).toEqual(['curriculum']);
    expect(result.reply).toBe(revised);
    expect(result.reply).not.toContain('học phí');
    expect(result.suggestedTopicId).toBeNull();
  });

  it('available and valuable: evaluator keep sends the reply untouched', async () => {
    const reply =
      CURRICULUM_ANSWER + ' Anh/Chị có muốn biết thêm về chế độ ăn uống của bé không ạ?';
    const evaluate = vi.fn(async () => ({ verdict: 'keep' as const }));
    const result = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply,
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: EMPTY_HISTORY,
      evaluate,
    });
    expect(result.reply).toBe(reply);
    expect(result.suggestedTopicId).toBe('meals');
  });

  it('keep is rejected by server ground truth when the topic is unavailable', async () => {
    const evaluate = vi.fn(async () => ({ verdict: 'keep' as const }));
    const result = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply: CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION,
      availableTopicIds: new Set(['curriculum']),
      history: EMPTY_HISTORY,
      evaluate,
    });
    expect(result.reply).toBe(SUGGESTION_SAFE_REPLY);
  });

  it('available but low value / repeated: evaluator replaces with a coherent full reply', async () => {
    const revised = `${CURRICULUM_ANSWER}\n\nNếu Anh/Chị quan tâm, em có thể chia sẻ thêm về các hoạt động ngoại khóa ạ.`;
    const evaluate = vi.fn(async () => ({
      verdict: 'replace' as const,
      revisedReply: revised,
      suggestedTopicId: 'extracurricular',
    }));
    const result = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply: CURRICULUM_ANSWER + ' Anh/Chị có muốn biết thêm về chế độ ăn uống của bé không ạ?',
      availableTopicIds: new Set(['curriculum', 'meals', 'extracurricular']),
      history: {
        sentReplies: ['Dạ vâng ạ.', 'Dạ em ghi nhận ạ.', 'Dạ em đã chia sẻ ạ.'],
        customerMessages: ['Chế độ ăn uống của bé thế nào?'],
      },
      evaluate,
    });
    expect(result.reply).toBe(revised);
    expect(result.suggestedTopicId).toBe('extracurricular');
  });

  it('no suggestion in reply: evaluator is never called', async () => {
    const evaluate = vi.fn(async () => ({ verdict: 'keep' as const }));
    const result = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply: CURRICULUM_ANSWER,
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: EMPTY_HISTORY,
      evaluate,
    });
    expect(evaluate).not.toHaveBeenCalled();
    expect(result.suggestedTopicId).toBe('meals');
  });

  it('evaluator failure or absence: safe reply, never a cut, never unevaluated', async () => {
    const reply = CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION;
    const failed = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply,
      availableTopicIds: new Set(['curriculum']),
      history: EMPTY_HISTORY,
      evaluate: async () => { throw new Error('provider down'); },
    });
    expect(failed.reply).toBe(SUGGESTION_SAFE_REPLY);

    const missing = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply,
      availableTopicIds: new Set(['curriculum', 'tuition']),
      history: EMPTY_HISTORY,
    });
    expect(missing.reply).toBe(SUGGESTION_SAFE_REPLY);
  });
});

describe('suggestion review: server append when no model suggestion', () => {
  it('repeat suppression and frequency cap still apply', async () => {
    const priorSuggestion =
      'Dạ em đã chia sẻ ạ.\n\nNếu Anh/Chị quan tâm, em có thể chia sẻ thêm về chế độ ăn uống của bé ạ.';
    const result = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học có gì nữa không?',
      reply: CURRICULUM_ANSWER,
      availableTopicIds: new Set(['curriculum', 'meals', 'extracurricular']),
      history: {
        sentReplies: [priorSuggestion, 'Dạ vâng ạ.', 'Dạ em ghi nhận ạ.'],
        customerMessages: ['Chương trình học thế nào?'],
      },
    });
    expect(result.suggestedTopicId).not.toBe('meals');

    const capped = await reviewSuggestionPolicy({
      customerMessage: 'Chương trình học có gì nữa không?',
      reply: CURRICULUM_ANSWER,
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: { sentReplies: [priorSuggestion], customerMessages: [] },
    });
    expect(capped.suggestedTopicId).toBeNull();
    expect(capped.reason).toBe('frequency_cap');
  });

  it('fallback, handoff, greeting and unevidenced turns get no suggestion and no cut', async () => {
    const fallback =
      'Dạ, hiện tại em chưa có thông tin chính xác về nội dung này để tư vấn cho Anh/Chị ạ. Anh/Chị có muốn gặp nhân viên tư vấn không ạ?';
    const fb = await reviewSuggestionPolicy({
      customerMessage: 'Học phí bao nhiêu?',
      reply: fallback,
      availableTopicIds: new Set(['tuition', 'admission_process']),
      history: EMPTY_HISTORY,
    });
    expect(fb.reply).toBe(fallback);
    expect(fb.suggestedTopicId).toBeNull();

    const greeting = await reviewSuggestionPolicy({
      customerMessage: 'Xin chào',
      reply: 'Dạ, em chào Anh/Chị ạ! Em có thể hỗ trợ gì cho Anh/Chị hôm nay ạ?',
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: EMPTY_HISTORY,
    });
    expect(greeting.suggestedTopicId).toBeNull();
  });
});
