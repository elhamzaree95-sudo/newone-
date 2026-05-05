import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetMessages,
  getGetMessagesQueryKey,
  useSendMessage,
  useMarkMessagesRead,
  useEditMessage,
  useDeleteMessage,
  useGetConversation,
  getListConversationsQueryKey,
} from "@workspace/api-client-react";
import type { Message } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, Check, CheckCheck, Edit2, Trash2, X, Loader2 } from "lucide-react";
import { format, isToday, isYesterday } from "date-fns";
import { useToast } from "@/hooks/use-toast";

function TypingIndicator() {
  return (
    <div className="flex items-end gap-2 mb-2">
      <div className="flex items-center gap-1 bg-card border border-border rounded-2xl rounded-bl-sm px-3 py-2.5">
        <span className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.3s]" />
        <span className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.15s]" />
        <span className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" />
      </div>
    </div>
  );
}

function formatMsgTime(dateStr: string) {
  const d = new Date(dateStr);
  return format(d, "HH:mm");
}

function formatDayLabel(dateStr: string): string {
  const d = new Date(dateStr);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "MMMM d, yyyy");
}

export default function ChatPage() {
  const params = useParams<{ friendId: string }>();
  const friendId = parseInt(params.friendId ?? "0", 10);
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { socket, typingUsers } = useSocket();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [input, setInput] = useState("");
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editContent, setEditContent] = useState("");
  const [hoveredMessageId, setHoveredMessageId] = useState<number | null>(null);

  const { data: conversation, isError: convError } = useGetConversation(friendId, {
    query: { enabled: !!friendId, queryKey: ["getConversation", friendId] },
  });

  const { data: messages, isLoading } = useGetMessages(
    friendId,
    undefined,
    { query: { enabled: !!friendId, queryKey: getGetMessagesQueryKey(friendId) } },
  );

  const sendMessage = useSendMessage();
  const markRead = useMarkMessagesRead();
  const editMessage = useEditMessage();
  const deleteMessage = useDeleteMessage();

  // Redirect if not friends
  useEffect(() => {
    if (convError) {
      toast({ title: "Cannot open chat", description: "You are not friends with this user.", variant: "destructive" });
      setLocation("/");
    }
  }, [convError, setLocation, toast]);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Mark as read when viewing
  useEffect(() => {
    if (!friendId || !messages || messages.length === 0) return;
    const hasUnread = messages.some((m) => m.senderId === friendId && !m.isRead);
    if (hasUnread) {
      markRead.mutate(
        { friendId },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
          },
        },
      );
    }
  }, [messages, friendId]);

  const handleSend = () => {
    const content = input.trim();
    if (!content) return;
    setInput("");

    if (socket) socket.emit("typing", { toUserId: friendId, isTyping: false });

    sendMessage.mutate(
      { friendId, data: { content } },
      {
        onSuccess: (msg) => {
          queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) => {
            if (!old) return [msg];
            if (old.find((m) => m.id === msg.id)) return old;
            return [...old, msg];
          });
          queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        },
        onError: (err: any) => {
          toast({ title: "Send failed", description: err?.data?.error ?? "Error", variant: "destructive" });
        },
      },
    );
  };

  const handleTyping = (val: string) => {
    setInput(val);
    if (!socket) return;
    socket.emit("typing", { toUserId: friendId, isTyping: true });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("typing", { toUserId: friendId, isTyping: false });
    }, 2000);
  };

  const handleEditSave = () => {
    if (!editingMessage || !editContent.trim()) return;
    editMessage.mutate(
      { messageId: editingMessage.id, data: { content: editContent.trim() } },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getGetMessagesQueryKey(friendId, {}), (old: Message[] | undefined) =>
            old?.map((m) => (m.id === updated.id ? updated : m)),
          );
          setEditingMessage(null);
          setEditContent("");
        },
        onError: (err: any) => toast({ title: "Edit failed", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  const handleDelete = (messageId: number, forBoth: boolean) => {
    deleteMessage.mutate(
      { messageId, params: { forBoth } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMessagesQueryKey(friendId, {}) });
        },
        onError: (err: any) => toast({ title: "Delete failed", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  // Group messages by day
  const grouped: { day: string; messages: Message[] }[] = [];
  if (messages) {
    let lastDay = "";
    for (const msg of messages) {
      const day = formatDayLabel(msg.createdAt);
      if (day !== lastDay) {
        grouped.push({ day, messages: [msg] });
        lastDay = day;
      } else {
        grouped[grouped.length - 1].messages.push(msg);
      }
    }
  }

  const friendTyping = typingUsers.has(friendId);
  const friend = conversation?.user;

  return (
    <AppLayout
      title={friend?.displayName ?? "Chat"}
      showBack
      backHref="/"
      headerRight={
        friend ? (
          <div className="flex items-center gap-2">
            <UserAvatar displayName={friend.displayName} avatarUrl={friend.avatarUrl} isOnline={friend.isOnline} size="sm" />
            <div className="hidden sm:block">
              <p className="text-xs text-muted-foreground">{friend.isOnline ? "Online" : friend.lastSeen ? `Last seen ${format(new Date(friend.lastSeen), "HH:mm")}` : "Offline"}</p>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col h-full overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-0.5">
          {isLoading && (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            </div>
          )}

          {!isLoading && messages?.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <p className="text-sm text-muted-foreground">No messages yet. Say hello!</p>
            </div>
          )}

          {grouped.map(({ day, messages: dayMsgs }) => (
            <div key={day}>
              {/* Day label */}
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground font-medium px-2">{day}</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              {dayMsgs.map((msg) => {
                const isMine = msg.senderId === user?.id;
                const isHovered = hoveredMessageId === msg.id;

                return (
                  <div
                    key={msg.id}
                    data-testid={`message-${msg.id}`}
                    className={`flex mb-1.5 ${isMine ? "justify-end" : "justify-start"}`}
                    onMouseEnter={() => setHoveredMessageId(msg.id)}
                    onMouseLeave={() => setHoveredMessageId(null)}
                  >
                    <div className={`flex items-end gap-2 max-w-[75%] sm:max-w-[60%] ${isMine ? "flex-row-reverse" : ""}`}>
                      {!isMine && (
                        <UserAvatar displayName={friend?.displayName ?? ""} avatarUrl={friend?.avatarUrl} size="sm" className="mb-0.5" />
                      )}

                      <div className="flex flex-col">
                        <div className={`relative group px-3.5 py-2 rounded-2xl ${isMine ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card text-foreground border border-border rounded-bl-sm"}`}>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                          {msg.isEdited && (
                            <span className={`text-[10px] ${isMine ? "text-primary-foreground/60" : "text-muted-foreground"} ml-1`}>(edited)</span>
                          )}

                          {/* Action buttons */}
                          {isHovered && (
                            <div className={`absolute top-0 ${isMine ? "left-0 -translate-x-full pr-2" : "right-0 translate-x-full pl-2"} flex items-center gap-1`}>
                              {isMine && (
                                <>
                                  <button
                                    data-testid={`button-edit-${msg.id}`}
                                    onClick={() => { setEditingMessage(msg); setEditContent(msg.content); }}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-foreground transition-colors"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                  </button>
                                  <button
                                    data-testid={`button-delete-${msg.id}`}
                                    onClick={() => handleDelete(msg.id, true)}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-destructive transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                              {!isMine && (
                                <button
                                  onClick={() => handleDelete(msg.id, false)}
                                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-destructive transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className={`flex items-center gap-1 mt-0.5 px-1 ${isMine ? "justify-end" : "justify-start"}`}>
                          <span className="text-[10px] text-muted-foreground">{formatMsgTime(msg.createdAt)}</span>
                          {isMine && (
                            msg.isRead
                              ? <CheckCheck className="w-3 h-3 text-primary" />
                              : <Check className="w-3 h-3 text-muted-foreground" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {friendTyping && <TypingIndicator />}
          <div ref={messagesEndRef} />
        </div>

        {/* Edit mode bar */}
        {editingMessage && (
          <div className="flex items-center gap-2 px-3 py-2 bg-accent border-t border-border">
            <Edit2 className="w-4 h-4 text-primary flex-shrink-0" />
            <p className="text-xs text-muted-foreground flex-1 truncate">Editing: {editingMessage.content}</p>
            <button onClick={() => { setEditingMessage(null); setEditContent(""); }} className="text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Input */}
        <div className="px-3 sm:px-4 py-3 border-t border-border bg-sidebar/30 flex-shrink-0">
          {editingMessage ? (
            <div className="flex gap-2">
              <Input
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                placeholder="Edit message..."
                data-testid="input-edit-message"
                className="flex-1 bg-background"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleEditSave(); } }}
                autoFocus
              />
              <Button onClick={handleEditSave} disabled={editMessage.isPending} data-testid="button-save-edit" className="px-3">
                {editMessage.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              </Button>
              <Button variant="outline" onClick={() => { setEditingMessage(null); setEditContent(""); }} className="px-3">
                <X className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder="Message..."
                data-testid="input-message"
                className="flex-1 bg-background"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              />
              <Button
                onClick={handleSend}
                disabled={!input.trim() || sendMessage.isPending}
                data-testid="button-send"
                className="px-3"
              >
                {sendMessage.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
