import type { Judgment, Level, Reply } from "@/lib/types";

const CLOSING = "최종 판단은 소속 기관 IRB에 확인하세요";

const LEVEL_STYLE: Record<Level, string> = {
  높음: "bg-accent text-on-accent",
  낮음: "border border-accent text-accent",
  "추가 확인 필요": "bg-notice text-on-notice",
};

function omittedText(names: string[]) {
  return names.length === 0
    ? []
    : [`신호는 한 번에 3개까지 답해요. 나머지(${names.join(", ")})는 나누어 물어봐 주세요.`];
}

/** 다음 질문을 보낼 때 앞선 답변을 AI에게 글로 전해 준다. */
export function replyToText(reply: Reply): string {
  if (reply.type !== "judgment") return reply.message;
  return [
    ...reply.signals.map((s) => `[민감정보 - ${s.name}] ${s.level}: ${s.reason}`),
    `[IRB 심의] ${reply.irb.level}: ${reply.irb.reason}`,
    ...omittedText(reply.omittedSignals),
  ]
    .join("\n")
    .slice(0, 4000);
}

export function ReplyView({ reply }: { reply: Reply }) {
  if (reply.type !== "judgment") {
    return (
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl border border-line bg-surface px-4 py-3">
        {reply.message}
      </p>
    );
  }

  const { signals, irb } = reply;
  return (
    <div className="space-y-6 rounded-2xl border border-line bg-surface p-5">
      {omittedText(reply.omittedSignals).map((text) => (
        <p key={text} className="rounded-lg bg-notice px-3 py-2 text-sm text-on-notice">
          {text}
        </p>
      ))}
      {signals.map((signal, index) => (
        <Result
          key={index}
          title={`${signal.name}: 민감정보에 해당할 가능성`}
          judgment={signal}
        />
      ))}
      <Result title="IRB 심의가 필요할 가능성" judgment={irb}>
        {irb.level === "높음" && (
          <>
            <Items title="진행 절차" items={irb.steps} ordered />
            <Items title="필요한 문서" items={irb.requiredDocuments} />
            <Items title="문의할 곳" items={irb.contacts} />
          </>
        )}
      </Result>
      <p className="border-t border-line pt-4 font-medium">{CLOSING}</p>
    </div>
  );
}

function Result({
  title,
  judgment,
  children,
}: {
  title: string;
  judgment: Judgment;
  children?: React.ReactNode;
}) {
  return (
    <section className="space-y-3 border-line not-first:border-t not-first:pt-5">
      <h3 className="font-bold">{title}</h3>
      <p
        className={`inline-block rounded-md px-3 py-1 font-bold ${LEVEL_STYLE[judgment.level]}`}
      >
        {judgment.level}
      </p>
      <p>{judgment.reason}</p>
      <Items title="확인할 내용" items={judgment.toCheck} />
      {judgment.citations.length > 0 && (
        <div>
          <h4 className="text-sm font-bold">근거</h4>
          <ul className="mt-1 space-y-1 text-sm">
            {judgment.citations.map((citation) => (
              <li key={citation.url + citation.article}>
                <a
                  href={citation.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent underline underline-offset-2"
                >
                  {citation.title} {citation.article}
                </a>{" "}
                <span className="text-muted">({citation.date})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {children}
    </section>
  );
}

function Items({
  title,
  items,
  ordered = false,
}: {
  title: string;
  items: string[];
  ordered?: boolean;
}) {
  if (items.length === 0) return null;
  const List = ordered ? "ol" : "ul";
  return (
    <div>
      <h4 className="text-sm font-bold">{title}</h4>
      <List className={`mt-1 space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </List>
    </div>
  );
}
