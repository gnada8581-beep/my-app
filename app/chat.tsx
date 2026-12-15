"use client";

import { useEffect, useRef, useState } from "react";
import { findPrivateInfo, privateInfoMessage } from "@/lib/private-info";
import { MAX_INPUT_LENGTH, MAX_SENDS, UNKNOWN_ANSWER } from "@/lib/types";
import type { Reply, Turn } from "@/lib/types";
import { ReplyView, replyToText } from "./reply";

const EXAMPLES = [
  "스트레스 연구를 위해 심박을 측정하려고 해요.",
  "뇌파로 개인을 식별하는 기술을 연구하려고 해요.",
  "뇌졸중 환자를 모집해 뇌파를 측정하는 연구를 하려고 해요.",
];

type Message = { role: "user"; text: string } | { role: "assistant"; reply: Reply };

function toTurn(message: Message): Turn {
  if (message.role === "user") return message;
  const { reply } = message;
  return {
    role: "assistant",
    text: replyToText(reply),
    ...(reply.type === "question" && { topic: reply.topic }),
  };
}

export function Chat({
  checkedOn,
  nextCheckOn,
  sources,
}: {
  checkedOn: string;
  nextCheckOn: string;
  sources: string[];
}) {
  // 대화는 이 화면에만 있고 어디에도 저장하지 않는다. 새로고침하면 사라진다. (PRD 7번)
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastRef = useRef<HTMLLIElement>(null);

  const sends = messages.filter((message) => message.role === "user").length;
  const full = !loading && sends >= MAX_SENDS;

  // 새 말이 나오면 그 말의 첫 줄부터 보이게 한다.
  useEffect(() => {
    lastRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [messages.length]);

  const last = messages.at(-1);
  const asking = last?.role === "assistant" && last.reply.type === "question";

  async function send(written: string) {
    const text = written.trim();
    if (!text || loading || full) return;

    // 개인정보 형식이 있으면 서버로도 보내지 않고 입력창에 그대로 둔다. (PRD 예외 상황)
    const kinds = findPrivateInfo(text);
    if (kinds.length > 0) {
      setError(privateInfoMessage(kinds));
      inputRef.current?.focus();
      return;
    }

    const next: Message[] = [...messages, { role: "user", text }];
    const controller = new AbortController();
    pending.current = controller;
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turns: next.map(toTurn) }),
        signal: controller.signal,
      });
      const data: { reply?: Reply; error?: string } = await response
        .json()
        .catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!data.reply) {
        // Vercel 방화벽이 속도 제한으로 막으면 앱의 안내 문구 없이 429만 온다.
        throw new Error(
          data.error ??
            (response.status === 429
              ? "짧은 시간에 요청이 많았어요. 10분쯤 뒤에 다시 보내 주세요."
              : "답변을 받지 못했습니다. 다시 보내 주세요."),
        );
      }
      setMessages([...next, { role: "assistant", reply: data.reply }]);
    } catch (cause) {
      if (controller.signal.aborted) return;
      // 실패하면 쓴 내용을 입력창에 돌려놓아 바로 다시 보낼 수 있게 한다.
      setMessages(messages);
      setInput(text);
      setError(
        cause instanceof TypeError || !(cause instanceof Error)
          ? "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 보내 주세요."
          : cause.message,
      );
    }
    setLoading(false);
    inputRef.current?.focus();
  }

  function reset() {
    pending.current?.abort();
    setMessages([]);
    setInput("");
    setError("");
    setLoading(false);
    inputRef.current?.focus();
  }

  return (
    <div className="mx-auto flex h-dvh max-w-3xl flex-col px-4">
      <header className="flex items-center justify-between gap-4 border-b border-line py-4">
        <div>
          <h1 className="text-lg font-bold">생체신호 길잡이</h1>
          <p className="text-sm text-muted">자료 기준일 {checkedOn}</p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="shrink-0 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium hover:border-accent"
        >
          새 상담
        </button>
      </header>

      {/* 담당자가 정답표를 검토해 정확도를 확인하면 지운다. */}
      <p className="mt-3 rounded-lg bg-notice px-3 py-2 text-sm text-on-notice">
        시험판이에요. 판단이 정확한지 아직 전문 담당자의 검토를 받지 않았으니
        참고용으로만 쓰고, 소속 기관에 꼭 확인하세요.
      </p>

      {/* relative가 없으면 화면 읽기용 숨은 글자 때문에 페이지 전체가 길어진다. */}
      <main className="relative flex-1 overflow-y-auto py-6">
        {messages.length === 0 ? (
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl font-bold">어떤 생체신호를 측정하려고 하세요?</h2>
              <p className="text-muted">
                민감정보에 해당할 가능성과 IRB 심의가 필요할 가능성을 근거와
                함께 알려드려요. 빠진 내용은 하나씩 여쭤볼게요.
              </p>
            </div>
            <ul className="space-y-2">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <button
                    type="button"
                    onClick={() => {
                      setInput(example);
                      inputRef.current?.focus();
                    }}
                    className="w-full rounded-lg border border-line bg-surface px-4 py-3 text-left hover:border-accent"
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
            <details className="text-sm text-muted">
              <summary className="cursor-pointer">판단에 쓰는 자료 보기</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {sources.map((source) => (
                  <li key={source}>{source}</li>
                ))}
              </ul>
              <p className="mt-2">다음 개정 확인 예정일 {nextCheckOn}</p>
            </details>
          </div>
        ) : (
          <ol className="space-y-5" aria-live="polite">
            {messages.map((message, index) => (
              <li
                key={index}
                ref={index === messages.length - 1 ? lastRef : undefined}
                className={message.role === "user" ? "flex justify-end" : ""}
              >
                {message.role === "user" ? (
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-accent px-4 py-3 text-on-accent">
                    <span className="sr-only">내 질문: </span>
                    {message.text}
                  </p>
                ) : (
                  <ReplyView reply={message.reply} />
                )}
              </li>
            ))}
            {loading && (
              <li role="status" className="text-muted">자료를 확인하고 있어요. 10초쯤 걸려요.</li>
            )}
            {asking && !full && (
              <li>
                <button
                  type="button"
                  onClick={() => send(UNKNOWN_ANSWER)}
                  className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium hover:border-accent"
                >
                  {UNKNOWN_ANSWER}
                </button>
              </li>
            )}
          </ol>
        )}
      </main>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
        className="space-y-2 border-t border-line py-4"
      >
        {error && (
          <p role="alert" className="rounded-lg bg-notice px-3 py-2 text-sm text-on-notice">
            {error}
          </p>
        )}
        {full && (
          <p role="status" className="rounded-lg bg-notice px-3 py-2 text-sm text-on-notice">
            한 상담에서는 {MAX_SENDS}번까지 보낼 수 있어요. 계속하려면 새 상담을
            눌러 주세요.
          </p>
        )}
        <p id="privacy" className="text-sm font-medium">
          연구 대상자의 이름, 연락처, 실제 측정값을 입력하지 마세요.
        </p>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              // 한글을 조합하는 중의 Enter는 보내기로 보지 않는다.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send(input);
              }
            }}
            rows={2}
            maxLength={MAX_INPUT_LENGTH}
            aria-label="질문"
            aria-describedby="privacy"
            placeholder="측정하려는 신호와 목적을 적어 주세요"
            className="flex-1 resize-none rounded-lg border border-line bg-surface px-3 py-2 placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={loading || full || !input.trim()}
            className="rounded-lg bg-accent px-5 py-3 font-medium text-on-accent disabled:opacity-40"
          >
            보내기
          </button>
        </div>
        <p className="text-xs text-muted">
          입력한 내용은 답변을 만들기 위해 외부 AI 서비스(OpenAI)로 전송돼요. 이
          앱은 대화를 저장하지 않아요.
        </p>
      </form>
    </div>
  );
}
