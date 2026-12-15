// 화면과 서버가 함께 쓰는 형식. 비밀 값이나 서버 전용 코드를 넣지 않는다.

export const LEVELS = ["높음", "낮음", "추가 확인 필요"] as const;
export type Level = (typeof LEVELS)[number];

// AI가 추가로 물을 수 있는 항목. 앞의 3개는 민감정보, 뒤의 2개는 IRB 판단용이다. (PRD 5번)
export const TOPICS = [
  "측정 목적",
  "개인 식별 여부",
  "건강 상태 추론 여부",
  "연구 대상자",
  "신체 부담 여부",
] as const;
export type Topic = (typeof TOPICS)[number];

export type Citation = {
  title: string;
  article: string;
  url: string;
  date: string;
};

export type Judgment = {
  level: Level;
  reason: string;
  citations: Citation[];
  /** "추가 확인 필요"일 때 사용자가 확인할 내용 */
  toCheck: string[];
};

export type Reply =
  | { type: "question"; topic: Topic; message: string }
  | { type: "out_of_scope"; message: string }
  | {
      type: "judgment";
      signals: ({ name: string } & Judgment)[];
      irb: Judgment & {
        steps: string[];
        requiredDocuments: string[];
        contacts: string[];
      };
    };

// 화면이 서버로 보내는 대화 한 줄
export type Turn =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; topic?: Topic };

export const MAX_INPUT_LENGTH = 1000;
/** 한 상담에서 사용자가 보낼 수 있는 횟수 (PLAN 6번) */
export const MAX_SENDS = 10;
