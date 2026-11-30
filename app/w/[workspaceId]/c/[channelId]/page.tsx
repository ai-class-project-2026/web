"use client";

// 채팅 화면: 가운데 메시지 + AI 일정 카드, 오른쪽 [일정 | 멤버] 탭.
// 진짜 서버면 useMessages / useSuggestions(@/lib/ws), 데모(/w/demo…)면 lib/dummy.ts 데이터를 써요.
//
// 마우스 이동 줄이기
//  - 오른쪽 칸 전환 버튼은 채널 제목 줄 오른쪽 끝 한곳에 모았어요.
//  - 일정 추가는 입력창 왼쪽 일정 버튼, 또는 메시지에 마우스를 올려 나오는 일정 버튼으로 바로.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { TopBar, TopBarDivider, TopBarTitle } from "@/components/app/TopBar";
import { EventDialog, type EventDraft } from "@/components/calendar/EventDialog";
import { MessageInput } from "@/components/chat/MessageInput";
import { MessageList, type TimelineCard } from "@/components/chat/MessageList";
import type { ReportFn } from "@/components/chat/MaskedMessage";
import { ScheduleCard } from "@/components/schedule-card/ScheduleCard";
import { errorText, todayStr } from "@/components/ui/format";
import { IconAI, IconCalendar, IconChannel, IconEventAdd, IconMembers } from "@/components/ui/icons";
import { rememberChannel } from "@/components/workspace/BackToChat";
import { Splash } from "@/components/workspace/WorkspaceShell";
import { MembersPanel } from "@/components/workspace/MembersPanel";
import { UpcomingPanel } from "@/components/workspace/UpcomingPanel";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";
import { api, type Event, type EventField, type EventInput, type Message, type Suggestion } from "@/lib/api";
import { demoModerate } from "@/lib/dummy";
import { useMessages, useSuggestions } from "@/lib/ws";

type Action = "added" | "edited" | "ignored";

export default function ChatPage() {
  const channelId = Number(useParams<{ channelId: string }>().channelId);
  const { demo, status, channels, base } = useWorkspace();
  // key: 채널을 옮기면 화면 상태(스크롤 등)를 새로 시작
  if (demo) return <DemoChat key={channelId} channelId={channelId} />;
  // 불러오는 동안에는 소켓도 열지 않아요 (없는 채널로 연결을 시도하지 않게)
  if (status !== "ready") return null;
  // 주소의 채널이 이 프로젝트에 없으면(잘못된 번호, 다른 프로젝트 채널) 연결하지 않고 안내해요
  if (!channels.some((c) => c.id === channelId)) return <ChannelNotFound base={base} first={channels[0]?.id} />;
  return <LiveChat key={channelId} channelId={channelId} />;
}

function ChannelNotFound({ base, first }: { base: string; first?: number }) {
  return (
    <Splash tone="error">
      <p>없는 채널이거나 들어갈 수 없는 채널이에요</p>
      {first !== undefined && (
        <div className="mt-4 flex justify-center">
          <Link href={`${base}/c/${first}`} className={buttonVariants({ variant: "outline" })}>첫 채널로 가기</Link>
        </div>
      )}
    </Splash>
  );
}

/* 진짜 서버 */
function LiveChat({ channelId }: { channelId: number }) {
  const ws = useWorkspace();
  const { messages, send, loadOlder, hasMore, loadError, loaded, denied } = useMessages(channelId);
  // 다른 팀원이 카드를 처리해 일정이 바뀌면 WorkspaceProvider가 "일정 바뀜" 알림을 받아 캘린더와 오른쪽 일정 칸을 새로고침해요
  const { suggestions, registered, taken, act, revise } = useSuggestions(channelId);

  const onAct = async (s: Suggestion, action: Action, edited?: EventInput, changed?: EventField[]) => {
    try {
      const r = await act(s.id, action, edited, changed);
      // 409: 다른 사람이 먼저 처리했어요. 카드는 이미 지워졌고, 바뀐 일정만 새로 받아요.
      if (r.conflict) {
        ws.reloadEvents();
        return null;
      }
      if (!r.ok) return errorText(r.error);
      if (action !== "ignored") ws.reloadEvents(); // 캘린더/오른쪽 일정 새로고침
      return null;
    } catch {
      return "서버에 연결할 수 없어요";
    }
  };

  const onRevise = async (s: Suggestion, text: string) => {
    try {
      const r = await revise(s.id, text);
      return r.ok ? r.changed : errorText(r.error);
    } catch {
      return "서버에 연결할 수 없어요";
    }
  };

  const onReport: ReportFn = async (message_id, type) => {
    try {
      const { error, response } = await api.POST("/reports", { body: { message_id, type } });
      return response.ok ? null : errorText(error);
    } catch {
      return "서버에 연결할 수 없어요";
    }
  };

  // 소켓은 로그인 만료도 1008로 닫아서 401 처리가 돌지 않아요.
  // 한 번 물어봐서 만료였으면 @/lib/api의 401 처리가 로그인 화면으로 보내요
  useEffect(() => {
    if (denied) api.GET("/auth/me").catch(() => {});
  }, [denied]);

  // 서버가 이 채널을 거부했어요(1008): 다시 연결해도 소용없으니 안내만 보여줘요
  if (denied) return <ChannelNotFound base={ws.base} first={ws.channels.find((c) => c.id !== channelId)?.id} />;

  return (
    <ChatView
      channelId={channelId}
      messages={messages}
      hasMore={hasMore}
      onLoadOlder={loadOlder}
      onSend={send}
      suggestions={suggestions}
      registered={registered}
      taken={taken}
      onAct={onAct}
      onRevise={onRevise}
      onReport={onReport}
      loaded={loaded}
      loadError={loadError}
    />
  );
}

/* 데모: 메시지와 카드를 화면 안에서만 바꿔요 */
function DemoChat({ channelId }: { channelId: number }) {
  const ws = useWorkspace();
  const chat = ws.demoChat!;
  const messages = chat.messages.filter((m) => m.channel_id === channelId);
  const suggestions = chat.suggestions.filter((s) => s.channel_id === channelId);
  const { setMessages, setSuggestions } = chat;
  const me = ws.me!;

  const send = useCallback(
    async (text: string) => {
      const m: Message = {
        id: Date.now(), channel_id: channelId, user_id: me.id, user_name: me.name, text,
        created_at: new Date().toISOString(), ...demoModerate(text),
      };
      setMessages((ms) => [...ms, m]);
      return { ok: true };
    },
    [channelId, me, setMessages],
  );

  const onAct = async (s: Suggestion, action: Action, edited?: EventInput) => {
    const { kind, event, event_id } = s.payload;
    if (action !== "ignored") {
      const e = edited ?? { ...event };
      if (kind === "add") await ws.createEvent({ ...e, weekday: undefined } as EventInput);
      if (kind === "update" && event_id) await ws.updateEvent(event_id, { ...e, status: "confirmed" });
      if (kind === "cancel" && event_id) await ws.updateEvent(event_id, { status: "cancelled" });
    }
    setSuggestions((ss) => ss.filter((x) => x.id !== s.id));
    return null;
  };

  return (
    <ChatView
      channelId={channelId}
      messages={messages}
      hasMore={false}
      onLoadOlder={() => {}}
      onSend={send}
      suggestions={suggestions}
      onAct={onAct}
      onReport={async () => null}
    />
  );
}

/* 공통 화면 */
function ChatView({ channelId, messages, hasMore, onLoadOlder, onSend, suggestions, registered = [], taken = [], onAct, onRevise, onReport, loaded = true, loadError = false }: {
  channelId: number;
  messages: Message[];
  hasMore: boolean;
  onLoadOlder: () => void | Promise<void>;
  onSend: (text: string, clientId: string) => unknown;
  suggestions: Suggestion[];
  /** 내가 등록해서 "등록됨"으로 보여 줄 카드 */
  registered?: Suggestion[];
  /** 다른 팀원이 먼저 처리해서 닫힌 카드. 내가 수정 폼을 열어 둔 카드만 안내와 함께 남겨요 */
  taken?: Suggestion[];
  loaded?: boolean;
  loadError?: boolean;
  onAct: (s: Suggestion, action: Action, edited?: EventInput, changed?: EventField[]) => Promise<string | null>;
  /** 카드를 한 줄 말로 고치기 (데모에는 없어요) */
  onRevise?: (s: Suggestion, text: string) => Promise<string[] | string>;
  onReport: ReportFn;
}) {
  const ws = useWorkspace();
  const channel = ws.channels.find((c) => c.id === channelId);
  const [panel, setPanel] = useState<"schedule" | "members" | null>("schedule");
  const [draft, setDraft] = useState<EventDraft | null>(null);
  // 일정 변경 카드를 누른 순간의 원래 일정. "등록됨" 카드의 줄 그은 줄은 바뀐 뒤의 일정이 아니라 이 값을 보여 줘요
  const [before, setBefore] = useState<Record<number, Event | undefined>>({});
  // 수정 폼을 열어 둔 카드. 그 사이 다른 팀원이 처리해도 폼이 말없이 사라지지 않게 기억해요
  const [editing, setEditing] = useState<Set<number>>(new Set());

  // 캘린더·할 일 화면의 "채팅으로 돌아가기"가 이 채널로 돌아오게 기억해 둬요
  useEffect(() => rememberChannel(ws.base, channelId), [ws.base, channelId]);

  const doneIds = new Set(registered.map((s) => s.id));
  const takenIds = new Set(taken.map((s) => s.id));
  const cards: TimelineCard[] = [
    ...suggestions.filter((s) => !doneIds.has(s.id)),
    ...registered,
    ...taken.filter((s) => editing.has(s.id) && !doneIds.has(s.id)),
  ].map((s) => ({
    key: `s${s.id}`,
    created_at: s.created_at,
    node: (
      <ScheduleCard
        suggestion={s}
        registered={doneIds.has(s.id)}
        taken={takenIds.has(s.id)}
        onEditingChange={(on) => setEditing((ids) => {
          const next = new Set(ids);
          if (on) next.add(s.id);
          else next.delete(s.id);
          return next;
        })}
        current={doneIds.has(s.id) ? before[s.id] : ws.events.find((e) => e.id === s.payload.event_id)}
        onAct={(action, edited, changed) => {
          if (!doneIds.has(s.id)) setBefore((b) => ({ ...b, [s.id]: ws.events.find((e) => e.id === s.payload.event_id) }));
          return onAct(s, action, edited, changed);
        }}
        onRevise={onRevise && ((text) => onRevise(s, text))}
      />
    ),
  }));

  const toggle = (p: "schedule" | "members") => setPanel((cur) => (cur === p ? null : p));

  return (
    <div className="flex min-h-0 flex-1">
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* 상단 바: 왼쪽 채널 이름, 오른쪽 끝에 오른쪽 칸 전환 버튼 */}
        <TopBar>
          <TopBarTitle icon={IconChannel}>{channel?.name ?? "채널"}</TopBarTitle>
          {ws.workspace?.ai_schedule_on && (
            <div className="hidden min-w-0 items-center gap-3 sm:flex">
              <TopBarDivider />
              <span className="flex min-w-0 items-center gap-1.5 truncate text-sm" title="대화에서 일정을 찾아 카드로 알려줘요">
                <IconAI className="size-4 shrink-0" /> <span className="hl truncate">AI 일정 도우미 켜짐</span>
              </span>
            </div>
          )}
          <div className="ml-auto hidden shrink-0 items-center gap-1 xl:flex">
            <ToolButton active={panel === "schedule"} onClick={() => toggle("schedule")} label="다가오는 일정 보기">
              <IconCalendar className="size-5" /> 일정
            </ToolButton>
            <ToolButton active={panel === "members"} onClick={() => toggle("members")} label="멤버 목록 보기">
              <IconMembers className="size-5" /> 멤버 <span className="tabular-nums">{ws.members.length}</span>
            </ToolButton>
          </div>
        </TopBar>

        <MessageList
          messages={messages}
          hasMore={hasMore}
          onLoadOlder={onLoadOlder}
          meId={ws.me?.id}
          cards={cards}
          filterMode={ws.workspace?.filter_mode}
          isOwner={ws.isOwner}
          onReport={onReport}
          loaded={loaded}
          historyError={loadError}
          // 이모지는 글자 두 칸이라 slice로 자르면 반쪽이 남아요: 글자(코드포인트) 단위로 잘라요
          onMakeEvent={(m) => setDraft({ date: todayStr(), title: Array.from(m.text).slice(0, 40).join("") })}
        />
        <MessageInput
          draftKey={channelId}
          onSend={onSend}
          placeholder={`#${channel?.name ?? "채널"}에 메시지 보내기`}
          leading={
            <button
              type="button"
              onClick={() => setDraft({ date: todayStr() })}
              title="일정 바로 추가"
              aria-label="일정 바로 추가"
              className="flex h-9 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
            >
              <IconEventAdd className="size-5" /> 일정
            </button>
          }
        />
      </main>

      {panel && (
        <aside className="hidden w-66 shrink-0 overflow-y-auto border-l bg-sidebar px-2 py-3 xl:block">
          {panel === "schedule" ? <UpcomingPanel /> : <MembersPanel />}
        </aside>
      )}

      <EventDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}

function ToolButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm transition",
        active ? "bg-secondary font-medium text-secondary-foreground" : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
