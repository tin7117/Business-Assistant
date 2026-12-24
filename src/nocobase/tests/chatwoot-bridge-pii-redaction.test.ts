import { describe, expect, it } from 'vitest';
import { redactPii, rehydratePii } from '../packages/app-plugin-chatwoot-bridge/server/pii-redaction';

describe('redactPii/rehydratePii', () => {
  it('replaces a single Vietnamese phone number with a shortcode and recovers it', () => {
    const { redacted, tokens } = redactPii('em tên Tín, sđt 0901234567, muốn hỏi lớp cho bé');
    expect(redacted).toBe('em tên Tín, sđt [PHONE_1], muốn hỏi lớp cho bé');
    expect(rehydratePii('Dạ em đã ghi nhận số [PHONE_1] ạ', tokens)).toBe(
      'Dạ em đã ghi nhận số 0901234567 ạ',
    );
  });

  it('replaces a single email with a shortcode and recovers it', () => {
    const { redacted, tokens } = redactPii('liên hệ em qua tin@example.com nhé');
    expect(redacted).toBe('liên hệ em qua [EMAIL_1] nhé');
    expect(rehydratePii('đã ghi nhận email [EMAIL_1]', tokens)).toBe(
      'đã ghi nhận email tin@example.com',
    );
  });

  it('numbers multiple values of the same kind independently', () => {
    const { redacted, tokens } = redactPii('số 1 là 0901234567, số 2 là 0912345678');
    expect(redacted).toBe('số 1 là [PHONE_1], số 2 là [PHONE_2]');
    expect(tokens.get('[PHONE_1]')).toBe('0901234567');
    expect(tokens.get('[PHONE_2]')).toBe('0912345678');
    expect(rehydratePii('[PHONE_1] và [PHONE_2]', tokens)).toBe('0901234567 và 0912345678');
  });

  it('handles mixed phone and email in one message', () => {
    const { redacted, tokens } = redactPii('gọi 0987654321 hoặc email a@b.com');
    expect(redacted).toBe('gọi [PHONE_1] hoặc email [EMAIL_1]');
    expect(rehydratePii('ok [PHONE_1] / [EMAIL_1]', tokens)).toBe('ok 0987654321 / a@b.com');
  });

  it('leaves a token the model hallucinated untouched instead of throwing', () => {
    const { tokens } = redactPii('không có pii gì ở đây');
    expect(rehydratePii('xin lỗi, [PHONE_1] không hợp lệ', tokens)).toBe(
      'xin lỗi, [PHONE_1] không hợp lệ',
    );
  });

  it('is a no-op when the text has no detectable PII', () => {
    const { redacted, tokens } = redactPii('mình muốn hỏi học phí lớp mầm non');
    expect(redacted).toBe('mình muốn hỏi học phí lớp mầm non');
    expect(tokens.size).toBe(0);
  });
});
