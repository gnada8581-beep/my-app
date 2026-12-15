// 하루 상담 횟수를 센다. 날짜와 횟수만 사용자의 브라우저(쿠키)에 두고 서버에는 남기지 않는다. (PLAN 6번)

const DAILY_LIMIT = 20;

export const USAGE_COOKIE = "daily-usage";

/** 하루 제한. 내 컴퓨터에서 시험할 때만 DAILY_LIMIT 환경 변수로 낮출 수 있다. */
export function dailyLimit() {
  const forTest =
    process.env.NODE_ENV !== "production" && Number(process.env.DAILY_LIMIT);
  return forTest || DAILY_LIMIT;
}

/** 한국 날짜. 예: 2026-12-15 */
function today(now: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);
}

/** 쿠키에 적힌 오늘 횟수. 날짜가 다르거나 형식이 틀리면 0이다. */
export function usedToday(cookie: string | undefined, now = new Date()) {
  const [, date, count] = cookie?.match(/^(\d{4}-\d{2}-\d{2})_(\d{1,4})$/) ?? [];
  return date === today(now) ? Number(count) : 0;
}

/** 상담 1건을 더한 쿠키 값 */
export function addUsage(cookie: string | undefined, now = new Date()) {
  return `${today(now)}_${usedToday(cookie, now) + 1}`;
}
