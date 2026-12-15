import { guides } from "./guides";
import laws from "./laws.json";

// AI가 근거로 쓸 수 있는 자료집. 누구나 볼 수 있는 공개 문서만 넣는다. (PRD 7번)
// 법 조항(laws.json)은 국가법령정보센터의 원문이고, 안내서(guides.ts)는 요약이다.

export type SourceDocument = {
  id: string;
  title: string;
  date: string;
  dateLabel: string; // "시행" 또는 "발행"
  kind: string; // "원문" 또는 "요약"
  articles: { article: string; text: string; url: string }[];
};

/** 원문과 같은지 확인한 날짜 */
export const CHECKED_ON = "2026-12-15";
/** 법령이 바뀌었는지 다시 확인할 날짜. 분기마다 확인하고 위 날짜와 함께 고친다. */
export const NEXT_CHECK_ON = "2027-03-15";

export const documents: SourceDocument[] = [...laws, ...guides];
