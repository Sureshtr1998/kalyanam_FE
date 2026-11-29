import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Loader2, MessageCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { post } from "./opsUtils";

/**
 * Agent → Ask (owner, 30 Nov 2026): a chat to understand things — how Meta
 * ads and their algorithm behave, how the app and the agent work, or for a
 * suggestion. It only explains; it never changes anything. The conversation
 * stays in this browser tab.
 */

type Msg = { role: "user" | "assistant"; content: string };

const STORE = "ops-ask-chat";
const SUGGESTIONS = [
  "What is Meta's learning phase and why shouldn't budgets change often?",
  "Why is cost per member different in each language?",
  "How does the agent decide to raise or cut a budget?",
  "What does ad frequency tell me, and when are ads tired?",
];

const load = (): Msg[] => {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "[]");
  } catch {
    return [];
  }
};

/** **bold** inside a line. */
const inline = (text: string) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );

/** Just enough markdown for the answers: paragraphs, bullet and numbered lists, bold. */
const Answer = ({ text }: { text: string }) => {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={blocks.length} className={cn("space-y-1 pl-5", list.ordered ? "list-decimal" : "list-disc")}>
        {list.items.map((it, i) => <li key={i}>{inline(it)}</li>)}
      </Tag>,
    );
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)/);
    const numbered = line.match(/^\d+[.)]\s+(.*)/);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flush();
    if (!line) continue;
    const heading = line.match(/^#{1,4}\s+(.*)/);
    blocks.push(
      <p key={blocks.length} className={cn(heading && "font-semibold")}>
        {inline(heading ? heading[1] : line)}
      </p>,
    );
  }
  flush();
  return <div className="space-y-2">{blocks}</div>;
};

export const AskView = () => {
  const [messages, setMessages] = useState<Msg[]>(load);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(messages));
    } catch {
      /* private mode: the chat just isn't kept */
    }
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: q }];
    setMessages(next);
    setDraft("");
    setBusy(true);
    try {
      const r = await post<{ answer: string }>("/manage/ops/chat", { messages: next }, true, 120000);
      setMessages([...next, { role: "assistant", content: r.answer }]);
    } catch {
      // Toast shown; put the question back so it can be sent again.
      setMessages(messages);
      setDraft(q);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col rounded-3xl border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold">
            <MessageCircle className="size-5" /> Ask
          </h3>
          <p className="text-xs text-muted-foreground">
            Meta ads, how the app and agent work, or a suggestion. It explains only; it never changes anything.
          </p>
        </div>
        {messages.length > 0 && (
          <Button size="xs" variant="ghost" className="rounded-full" disabled={busy} onClick={() => setMessages([])}>
            <RotateCcw /> New chat
          </Button>
        )}
      </div>

      <div className="max-h-[60vh] min-h-64 space-y-3 overflow-y-auto px-4 py-4 text-sm">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-muted-foreground">Try one of these, or ask your own:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-2xl border px-3 py-2 text-left text-xs hover:bg-accent"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] break-words rounded-2xl px-4 py-2.5",
                m.role === "user" ? "whitespace-pre-wrap bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {m.role === "user" ? m.content : <Answer text={m.content} />}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Thinking…
          </div>
        )}
        <div ref={end} />
      </div>

      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(draft);
            }
          }}
          placeholder="Ask anything…"
          rows={1}
          maxLength={4000}
          className="max-h-40 min-h-10 resize-none rounded-2xl"
          aria-label="Your question"
        />
        <Button type="submit" size="icon" className="shrink-0 rounded-full" disabled={busy || !draft.trim()} aria-label="Send">
          <ArrowUp />
        </Button>
      </form>
    </section>
  );
};
