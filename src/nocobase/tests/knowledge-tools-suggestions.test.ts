import { describe, expect, it } from 'vitest';
import {
  applySuggestionPolicy,
  availableTopicsFromDocuments,
  stripModelSuggestions,
} from '../packages/app-plugin-knowledge-tools/server/suggestions';
import * as publicServerEntry from '../packages/app-plugin-knowledge-tools/server/index';

const CURRICULUM_ANSWER =
  'Dạ, chương trình học của bé tập trung vào vận động, ngôn ngữ và kỹ năng tự lập theo độ tuổi ạ.';
const MODEL_TUITION_SUGGESTION =
  ' Anh/Chị có muốn biết thêm về học phí của cơ sở không ạ?';

describe('deterministic suggestions: public entry', () => {
  it('re-exports applyDeterministicSuggestion for execute.ts', () => {
    expect(typeof (publicServerEntry as any).applyDeterministicSuggestion).toBe('function');
  });
});

describe('deterministic suggestions: availability', () => {
  it('derives topics only from verified document metadata supplied by caller', () => {
    const available = availableTopicsFromDocuments([
      { title: 'Chương trình học mầm non', summary: 'Giáo trình theo độ tuổi' },
      { title: 'Thực đơn tuần', summary: 'Chế độ ăn uống', topic: 'meals' },
    ]);
    expect(available.has('curriculum')).toBe(true);
    expect(available.has('meals')).toBe(true);
    expect(available.has('tuition')).toBe(false);
  });
});

describe('deterministic suggestions: policy', () => {
  it('tuition unavailable: strips the model suggestion and adds none of its own about tuition', () => {
    const result = applySuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply: CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION,
      availableTopicIds: new Set(['curriculum']),
      history: { sentReplies: [], customerMessages: [] },
    });
    expect(result.reply).toBe(CURRICULUM_ANSWER);
    expect(result.reply).not.toContain('học phí');
    expect(result.suggestedTopicId).toBeNull();
  });

  it('available related topic: suggests it once, templated by the server', () => {
    const result = applySuggestionPolicy({
      customerMessage: 'Chương trình học của trường như thế nào?',
      reply: CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION,
      availableTopicIds: new Set(['curriculum', 'meals', 'tuition']),
      history: { sentReplies: [], customerMessages: [] },
    });
    expect(result.suggestedTopicId).toBe('meals');
    expect(result.reply).toContain('chia sẻ thêm về chế độ ăn uống của bé');
    expect(result.reply).not.toContain('học phí');
  });

  it('repeat suppression: never suggests the same topic twice, and caps frequency', () => {
    const priorSuggestion =
      'Dạ em đã chia sẻ ạ.\n\nNếu Anh/Chị quan tâm, em có thể chia sẻ thêm về chế độ ăn uống của bé ạ.';
    const result = applySuggestionPolicy({
      customerMessage: 'Chương trình học có gì nữa không?',
      reply: CURRICULUM_ANSWER,
      availableTopicIds: new Set(['curriculum', 'meals', 'extracurricular']),
      history: {
        sentReplies: [priorSuggestion, 'Dạ vâng ạ.', 'Dạ em ghi nhận ạ.'],
        customerMessages: ['Chương trình học thế nào?'],
      },
    });
    expect(result.suggestedTopicId).not.toBe('meals');

    const capped = applySuggestionPolicy({
      customerMessage: 'Chương trình học có gì nữa không?',
      reply: CURRICULUM_ANSWER,
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: { sentReplies: [priorSuggestion], customerMessages: [] },
    });
    expect(capped.suggestedTopicId).toBeNull();
    expect(capped.reason).toBe('frequency_cap');
  });

  it('fallback and handoff turns never get a suggestion', () => {
    const fallback =
      'Dạ, hiện tại em chưa có thông tin chính xác về nội dung này để tư vấn cho Anh/Chị ạ. Anh/Chị có muốn gặp nhân viên tư vấn không ạ?';
    const result = applySuggestionPolicy({
      customerMessage: 'Học phí bao nhiêu?',
      reply: fallback,
      availableTopicIds: new Set(['tuition', 'admission_process']),
      history: { sentReplies: [], customerMessages: [] },
    });
    expect(result.reply).toBe(fallback);
    expect(result.suggestedTopicId).toBeNull();

    const handoff = applySuggestionPolicy({
      customerMessage: 'Chương trình học thế nào?',
      reply: CURRICULUM_ANSWER,
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: { sentReplies: [], customerMessages: [] },
      handoffTurn: true,
    });
    expect(handoff.suggestedTopicId).toBeNull();
  });

  it('no-evidence / unrelated turns get no suggestion', () => {
    const greeting = applySuggestionPolicy({
      customerMessage: 'Xin chào',
      reply: 'Dạ, em chào Anh/Chị ạ! Em có thể hỗ trợ gì cho Anh/Chị hôm nay ạ?',
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: { sentReplies: [], customerMessages: [] },
    });
    expect(greeting.suggestedTopicId).toBeNull();

    const unevidenced = applySuggestionPolicy({
      customerMessage: 'Học phí bao nhiêu?',
      reply: 'Dạ, học phí của cơ sở hiện khá hợp lý ạ.',
      availableTopicIds: new Set(['curriculum', 'meals']),
      history: { sentReplies: [], customerMessages: [] },
    });
    expect(unevidenced.suggestedTopicId).toBeNull();
    expect(unevidenced.reason).toBe('current_topic_not_evidenced');
  });

  it('strip only removes trailing specific-topic offers, not the answer', () => {
    expect(stripModelSuggestions(CURRICULUM_ANSWER + MODEL_TUITION_SUGGESTION)).toBe(
      CURRICULUM_ANSWER,
    );
    expect(stripModelSuggestions(CURRICULUM_ANSWER)).toBe(CURRICULUM_ANSWER);
  });
});
