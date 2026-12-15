import { describe, expect, it } from "vitest";
import { applyRules, outputSchema, remainingTopics, unknownTopics } from "./assistant";
import type { ModelReply } from "./assistant";
import { documents } from "./sources";
import { TOPICS } from "./types";
import type { Turn } from "./types";

const real = { documentId: "pipa", article: "제23조" };
const fake = { documentId: "pipa", article: "제999조" };

function judgment(citations: (typeof real)[], steps = ["1단계"]): ModelReply {
  const base = { level: "높음" as const, reason: "이유", citations, toCheck: [] };
  return {
    type: "judgment",
    signals: [{ name: "심박", ...base }],
    omittedSignals: [],
    irb: { ...base, steps, requiredDocuments: [], contacts: [] },
  };
}

describe("근거 걸러내기", () => {
  it("자료집에 있는 조항은 링크와 함께 남긴다", () => {
    const reply = applyRules(judgment([real]), documents);
    if (reply.type !== "judgment") throw new Error("판단이어야 한다");
    expect(reply.signals[0].level).toBe("높음");
    expect(reply.signals[0].citations[0].url).toContain("law.go.kr");
  });

  it("자료집에 없는 조항만 대면 '추가 확인 필요'로 바꾼다", () => {
    const reply = applyRules(judgment([fake]), documents);
    if (reply.type !== "judgment") throw new Error("판단이어야 한다");
    expect(reply.signals[0].level).toBe("추가 확인 필요");
    expect(reply.irb.level).toBe("추가 확인 필요");
    expect(reply.irb.steps).toEqual([]);
  });
});

describe("IRB 안내", () => {
  it("'높음'이면 절차는 5단계까지, 문서와 기관은 빠짐없이 안내한다", () => {
    const steps = ["1", "2", "3", "4", "5", "6"];
    const reply = applyRules(judgment([real], steps), documents);
    if (reply.type !== "judgment") throw new Error("판단이어야 한다");
    expect(reply.irb.steps).toHaveLength(5);
    expect(reply.irb.requiredDocuments).not.toEqual([]);
    expect(reply.irb.contacts).not.toEqual([]);
  });
});

describe("추가 질문 개수", () => {
  const asked = (count: number): Turn[] =>
    TOPICS.slice(0, count).flatMap((topic): Turn[] => [
      { role: "user", text: "답" },
      { role: "assistant", text: "질문", topic },
    ]);

  it("이미 물은 항목은 다시 고를 수 없다", () => {
    const remaining = remainingTopics(asked(2));
    expect(remaining).toEqual(TOPICS.slice(2));
    const question = (topic: string) => ({
      reply: { type: "question", topic, message: "?" },
    });
    expect(outputSchema(remaining).safeParse(question(TOPICS[0])).success).toBe(false);
    expect(outputSchema(remaining).safeParse(question(TOPICS[2])).success).toBe(true);
  });

  it("5개를 모두 물으면 더 물을 수 없다", () => {
    const schema = outputSchema(remainingTopics(asked(5)));
    const question = { reply: { type: "question", topic: TOPICS[0], message: "?" } };
    expect(schema.safeParse(question).success).toBe(false);
  });

  it("판단이 끝나면 새로 물을 수 있다", () => {
    const turns: Turn[] = [...asked(5), { role: "assistant", text: "판단" }];
    expect(remainingTopics(turns)).toHaveLength(5);
  });
});

describe("예외 상황", () => {
  it("'잘 모르겠어요'라고 답한 항목의 판단은 '추가 확인 필요'만 고를 수 있다", () => {
    const turns: Turn[] = [
      { role: "user", text: "심박 측정" },
      { role: "assistant", text: "질문", topic: "건강 상태 추론 여부" },
      { role: "user", text: "잘 모르겠어요" },
    ];
    expect(unknownTopics(turns)).toEqual(["건강 상태 추론 여부"]);
    const schema = outputSchema(remainingTopics(turns), unknownTopics(turns));
    const high = judgment([real]);
    expect(schema.safeParse({ reply: high }).success).toBe(false);
    if (high.type !== "judgment") throw new Error("판단이어야 한다");
    high.signals[0].level = "추가 확인 필요";
    expect(schema.safeParse({ reply: high }).success).toBe(true);
  });

  it("신호가 3개를 넘으면 나머지는 이름만 알려준다", () => {
    const reply = judgment([real]);
    if (reply.type !== "judgment") throw new Error("판단이어야 한다");
    reply.signals = ["심박", "뇌파", "호흡", "체온"].map((name) => ({ ...reply.signals[0], name }));
    const result = applyRules(reply, documents);
    if (result.type !== "judgment") throw new Error("판단이어야 한다");
    expect(result.signals).toHaveLength(3);
    expect(result.omittedSignals).toEqual(["체온"]);
  });
});
