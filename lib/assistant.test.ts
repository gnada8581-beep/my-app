import { describe, expect, it } from "vitest";
import { applyRules, askBeforeJudging, outputSchema, remainingTopics, unknownTopics } from "./assistant";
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

describe("환자의 신호", () => {
  const signalLevel = (level: "높음" | "낮음", recruitsPatients: boolean) => {
    const reply = judgment([real]);
    if (reply.type !== "judgment") throw new Error("판단이어야 한다");
    reply.signals[0].level = level;
    const result = applyRules(reply, documents, recruitsPatients);
    if (result.type !== "judgment") throw new Error("판단이어야 한다");
    return result.signals[0];
  };

  it("AI가 '낮음'으로 답해도 '추가 확인 필요'와 확인할 내용으로 바꾼다", () => {
    expect(signalLevel("낮음", true).level).toBe("추가 확인 필요");
    expect(signalLevel("낮음", true).toCheck).not.toEqual([]);
  });

  it("'높음'이거나 환자가 아니면 그대로 둔다", () => {
    expect(signalLevel("높음", true).level).toBe("높음");
    expect(signalLevel("낮음", false).level).toBe("낮음");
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
      missingTopics: [], recruitsPatients: false,
      reply: { type: "question", topic, message: "?" },
    });
    expect(outputSchema(remaining).safeParse(question(TOPICS[0])).success).toBe(false);
    expect(outputSchema(remaining).safeParse(question(TOPICS[2])).success).toBe(true);
  });

  it("5개를 모두 물으면 더 물을 수 없다", () => {
    const schema = outputSchema(remainingTopics(asked(5)));
    const question = { missingTopics: [], recruitsPatients: false, reply: { type: "question", topic: TOPICS[0], message: "?" } };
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
    expect(schema.safeParse({ missingTopics: [], recruitsPatients: false, reply: high }).success).toBe(false);
    if (high.type !== "judgment") throw new Error("판단이어야 한다");
    high.signals[0].level = "추가 확인 필요";
    expect(schema.safeParse({ missingTopics: [], recruitsPatients: false, reply: high }).success).toBe(true);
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

describe("모르는 항목 처리", () => {
  const afterAnswer = (...answers: string[]) =>
    unknownTopics(
      answers.flatMap((text, index): Turn[] => [
        { role: "assistant", text: "질문", topic: TOPICS[index + 2] },
        { role: "user", text },
      ]),
    );

  it.each(["잘 모르겠어요", "모르겠습니다.", "음... 아직 잘 모르겠어요", "몰라요"])(
    "모른다는 답으로 본다: %s",
    (text) => expect(afterAnswer(text)).toEqual(["건강 상태 추론 여부"]),
  );

  it.each(["서로 모르는 성인 30명이요", "본인도 모르는 질병을 찾아요"])(
    "정상적인 답으로 본다: %s",
    (text) => expect(afterAnswer(text)).toEqual([]),
  );

  it("뒤에 그 항목을 알려주면 모르는 항목에서 뺀다", () => {
    expect(afterAnswer("잘 모르겠어요", "일반 성인이요")).toEqual(["건강 상태 추론 여부"]);
    expect(
      afterAnswer("잘 모르겠어요", "성인이요. 건강 상태는 추론하지 않아요"),
    ).toEqual([]);
  });

  it("묻지 않은 항목을 모르면 판단 대신 먼저 묻는다", () => {
    const output = { missingTopics: ["연구 대상자" as const], recruitsPatients: false, reply: judgment([real]) };
    const asked = askBeforeJudging(output, [...TOPICS]);
    expect(asked).toMatchObject({ type: "question", topic: "연구 대상자" });
    // 이미 물은 항목이면 되풀이하지 않고 판단한다.
    expect(askBeforeJudging(output, ["측정 목적"]).type).toBe("judgment");
  });
});
