// 전화번호, 이메일, 주민등록번호 형식을 찾는다. 이름은 자동으로 막기 어려워 화면 안내로 주의를 준다. (PRD 7번)

// 숫자 사이에 올 수 있는 구분 기호: 공백과 모든 문장 부호(점, 줄표, 빗금, 밑줄 등)
const GAP = String.raw`[\s\p{P}\p{S}]{0,3}`;
const DATE = String.raw`\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])`;

const PATTERNS = {
  // 앞 6자리가 날짜이고 뒤가 1~8로 시작하는 7자리일 때만 주민등록번호(외국인등록번호 포함)로 본다.
  주민등록번호: new RegExp(String.raw`(?<!\d)${DATE}${GAP}[1-8]\d{6}(?!\d)`, "u"),
  전화번호: new RegExp(
    String.raw`(?<!\d)(?:\+?82${GAP}0?|0)(?:1[016-9]|2|[3-6][1-5]|70|50\d)${GAP}\d{3,4}${GAP}\d{4}(?!\d)`,
    "u",
  ),
  이메일: /[\w.%+-]+\s?@\s?[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i,
} as const;

/** 글에 들어 있는 개인정보의 종류를 돌려준다. 없으면 빈 목록이다. */
export function findPrivateInfo(text: string): string[] {
  // 전각 숫자(０１０)도 일반 숫자로 바꾸고, 보이지 않는 글자는 지우고 본다.
  const normalized = text.normalize("NFKC").replace(/\p{Cf}/gu, "");
  return Object.entries(PATTERNS)
    .filter(([, pattern]) => pattern.test(normalized))
    .map(([kind]) => kind);
}

export function privateInfoMessage(kinds: string[]) {
  return `${kinds.join(", ")} 형식이 있어 보내지 않았어요. 그 부분을 지운 뒤 다시 보내 주세요.`;
}
