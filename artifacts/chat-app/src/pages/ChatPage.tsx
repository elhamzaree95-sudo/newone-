import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useLocation, Link } from "wouter";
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
import {
  Send, Check, CheckCheck, Edit2, Trash2, X, Loader2,
  Paperclip, Image, Video, Music, FileText, MapPin, Mic,
  MicOff, Reply, Download, Play, Pause, Smile,
} from "lucide-react";
import { format, isToday, isYesterday } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useFileUpload } from "@/hooks/use-file-upload";

// ---------- helpers ----------

function TypingIndicator() {
  return (
    <div className="flex items-end gap-2 mb-2 msg-in-left">
      <div className="flex items-center gap-1 bg-card border border-border rounded-2xl rounded-bl-sm px-4 py-3">
        <span className="w-2 h-2 bg-muted-foreground rounded-full typing-dot" />
        <span className="w-2 h-2 bg-muted-foreground rounded-full typing-dot" />
        <span className="w-2 h-2 bg-muted-foreground rounded-full typing-dot" />
      </div>
    </div>
  );
}

function formatMsgTime(dateStr: string) {
  return format(new Date(dateStr), "HH:mm");
}

function formatDayLabel(dateStr: string): string {
  const d = new Date(dateStr);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "MMMM d, yyyy");
}

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function getFileUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  if (path.startsWith("/objects/")) return `/api/storage${path}`;
  return path;
}

function isPureEmoji(str: string): boolean {
  const emojiRegex = /^(\p{Emoji_Presentation}|\p{Extended_Pictographic}|\s)+$/u;
  return emojiRegex.test(str.trim()) && str.trim().length <= 8;
}

// ---------- sticker panel ----------

const STICKER_CATEGORIES = [
  {
    label: "😊",
    stickers: ["😀","😂","🥹","😍","🥰","😎","🤩","😜","🤔","😴","😤","🥺","😭","😱","🤯","🫠","😏","🥳","🫶","😇"],
  },
  {
    label: "🎉",
    stickers: ["🎉","🎊","🎈","✨","🔥","💥","🌟","⭐","🏆","🎯","🎀","🎁","🪄","🎆","🥂","🍾","👑","🎸","🎤","🎭"],
  },
  {
    label: "❤️",
    stickers: ["❤️","🧡","💛","💚","💙","💜","🖤","🤍","💕","💞","💓","💗","💖","💝","💘","💟","🫀","💌","🌹","😘"],
  },
  {
    label: "🐱",
    stickers: ["🐱","🐶","🐼","🐨","🦊","🐸","🦁","🐯","🐧","🦋","🐙","🦈","🐬","🦄","🦖","🦜","🐝","🦋","🐺","🦔"],
  },
  {
    label: "🍕",
    stickers: ["🍕","🍔","🌮","🍣","🍜","🍦","🎂","🍩","🍪","🧁","🍫","🍓","🍔","☕","🧃","🥤","🍹","🌭","🥗","🍿"],
  },
  {
    label: "👍",
    stickers: ["👍","👎","👋","🤝","🙌","🤙","✌️","🤞","👏","🫶","💪","🙏","🤜","💯","✅","❌","🔑","💡","🚀","🌈"],
  },
];

function StickerPanel({ onSelect, onClose }: { onSelect: (emoji: string) => void; onClose: () => void }) {
  const [activeCategory, setActiveCategory] = useState(0);

  return (
    <div className="absolute bottom-full mb-2 left-0 bg-popover border border-border rounded-2xl shadow-2xl z-20 w-72 animate-in slide-in-from-bottom-2 duration-150 overflow-hidden">
      {/* Category tabs */}
      <div className="flex border-b border-border bg-muted/40">
        {STICKER_CATEGORIES.map((cat, i) => (
          <button
            key={i}
            onClick={() => setActiveCategory(i)}
            className={`flex-1 py-2.5 text-base transition-colors hover:bg-accent ${activeCategory === i ? "bg-accent border-b-2 border-primary" : ""}`}
          >
            {cat.label}
          </button>
        ))}
      </div>
      {/* Stickers grid */}
      <div className="grid grid-cols-5 gap-0.5 p-2 max-h-48 overflow-y-auto">
        {STICKER_CATEGORIES[activeCategory].stickers.map((emoji, i) => (
          <button
            key={i}
            onClick={() => { onSelect(emoji); onClose(); }}
            className="flex items-center justify-center h-10 w-full rounded-xl text-2xl hover:bg-accent transition-all active:scale-90"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- media renderers ----------

function ImageMessage({ msg, isMine }: { msg: Message; isMine: boolean }) {
  return (
    <div className="max-w-xs">
      {msg.content && (
        <p className={`text-sm mb-1 px-1 ${isMine ? "text-primary-foreground" : "text-foreground"}`}>{msg.content}</p>
      )}
      <img
        src={getFileUrl(msg.fileUrl)}
        alt={msg.fileName ?? "image"}
        className="rounded-xl max-w-full max-h-64 object-cover cursor-pointer hover:opacity-95 transition-opacity shadow-md"
        onClick={() => window.open(getFileUrl(msg.fileUrl), "_blank")}
      />
    </div>
  );
}

function VideoMessage({ msg, isMine }: { msg: Message; isMine: boolean }) {
  return (
    <div className="max-w-xs">
      {msg.content && (
        <p className={`text-sm mb-1 px-1 ${isMine ? "text-primary-foreground" : "text-foreground"}`}>{msg.content}</p>
      )}
      <video
        src={getFileUrl(msg.fileUrl)}
        controls
        className="rounded-xl max-w-full max-h-64 shadow-md"
      />
    </div>
  );
}

function AudioMessage({ msg, isMine }: { msg: Message; isMine: boolean }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const toggle = () => {
    if (!audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setPlaying(!playing);
  };

  return (
    <div className={`flex items-center gap-2.5 min-w-[180px] ${isMine ? "text-primary-foreground" : "text-foreground"}`}>
      <button
        onClick={toggle}
        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all active:scale-95 ${
          isMine ? "bg-primary-foreground/20 hover:bg-primary-foreground/30" : "bg-muted hover:bg-muted/80"
        }`}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className={`text-xs font-medium truncate ${isMine ? "text-primary-foreground" : "text-foreground"}`}>
          {msg.messageType === "voice" ? "Voice message" : (msg.fileName ?? "Audio")}
        </div>
        {msg.fileSize && (
          <div className={`text-[10px] ${isMine ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{formatFileSize(msg.fileSize)}</div>
        )}
      </div>
      <audio
        ref={audioRef}
        src={getFileUrl(msg.fileUrl)}
        onEnded={() => setPlaying(false)}
        className="hidden"
      />
    </div>
  );
}

function DocumentMessage({ msg, isMine }: { msg: Message; isMine: boolean }) {
  return (
    <a
      href={getFileUrl(msg.fileUrl)}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 min-w-[160px] hover:opacity-80 transition-opacity"
    >
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${isMine ? "bg-primary-foreground/20" : "bg-muted"}`}>
        <FileText className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-medium truncate ${isMine ? "text-primary-foreground" : "text-foreground"}`}>{msg.fileName ?? "Document"}</div>
        {msg.fileSize && (
          <div className={`text-[10px] ${isMine ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{formatFileSize(msg.fileSize)}</div>
        )}
      </div>
      <Download className="w-4 h-4 flex-shrink-0 opacity-60" />
    </a>
  );
}

function LocationMessage({ msg, isMine }: { msg: Message; isMine: boolean }) {
  const lat = msg.locationLat;
  const lng = msg.locationLng;
  if (lat == null || lng == null) return null;
  const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;

  return (
    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl overflow-hidden hover:opacity-90 transition-opacity max-w-xs">
      <div className={`flex items-center gap-2 px-3 py-2.5 ${isMine ? "bg-primary-foreground/10" : "bg-muted"}`}>
        <MapPin className="w-4 h-4 text-red-400 flex-shrink-0" />
        <span className={`text-sm font-medium ${isMine ? "text-primary-foreground" : "text-foreground"}`}>{msg.locationName ?? "Location"}</span>
      </div>
      <div className={`text-xs px-3 py-1.5 font-mono ${isMine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
        {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}
      </div>
    </a>
  );
}

function MessageContent({ msg, isMine }: { msg: Message; isMine: boolean }) {
  switch (msg.messageType) {
    case "image": return <ImageMessage msg={msg} isMine={isMine} />;
    case "video": return <VideoMessage msg={msg} isMine={isMine} />;
    case "audio":
    case "voice": return <AudioMessage msg={msg} isMine={isMine} />;
    case "document": return <DocumentMessage msg={msg} isMine={isMine} />;
    case "location": return <LocationMessage msg={msg} isMine={isMine} />;
    default:
      if (isPureEmoji(msg.content)) {
        return <p className="text-4xl leading-tight">{msg.content}</p>;
      }
      return <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>;
  }
}

function ReplyPreview({ msg, isMine }: { msg: Message; isMine: boolean }) {
  const reply = msg.replyToMessage;
  if (!reply) return null;

  const replyText = reply.messageType === "text"
    ? reply.content
    : reply.messageType === "image" ? "📷 Photo"
    : reply.messageType === "video" ? "🎥 Video"
    : reply.messageType === "audio" ? "🎵 Audio"
    : reply.messageType === "voice" ? "🎤 Voice message"
    : reply.messageType === "document" ? `📄 ${reply.fileName ?? "Document"}`
    : reply.messageType === "location" ? "📍 Location"
    : reply.content;

  return (
    <div className={`mb-2 px-2.5 py-1.5 rounded-lg border-l-2 ${isMine ? "border-primary-foreground/50 bg-primary-foreground/10" : "border-primary bg-muted/60"}`}>
      <p className={`text-[10px] font-semibold mb-0.5 ${isMine ? "text-primary-foreground/70" : "text-primary"}`}>
        {reply.senderId === msg.senderId ? "You" : "Them"}
      </p>
      <p className={`text-xs truncate ${isMine ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{replyText}</p>
    </div>
  );
}

// ---------- voice recorder ----------

function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setDuration(0);
      timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
      return true;
    } catch {
      return false;
    }
  };

  const stop = (): Promise<File | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder) { resolve(null); return; }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: "audio/webm" });
        resolve(file);
        recorder.stream.getTracks().forEach((t) => t.stop());
      };
      recorder.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      mediaRecorderRef.current = null;
    });
  };

  const cancel = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.stop();
      recorder.stream.getTracks().forEach((t) => t.stop());
    }
    setIsRecording(false);
    setDuration(0);
    if (timerRef.current) clearInterval(timerRef.current);
    mediaRecorderRef.current = null;
  };

  return { isRecording, duration, start, stop, cancel };
}

// ---------- attachment menu ----------

interface AttachMenuProps {
  onFile: (file: File, type: "image" | "video" | "audio" | "document") => void;
  onLocation: () => void;
  onClose: () => void;
}

function AttachMenu({ onFile, onLocation, onClose }: AttachMenuProps) {
  const makeInputRef = (accept: string, type: "image" | "video" | "audio" | "document") => {
    const el = document.createElement("input");
    el.type = "file";
    el.accept = accept;
    el.onchange = () => {
      const f = el.files?.[0];
      if (f) onFile(f, type);
      onClose();
    };
    el.click();
  };

  return (
    <div className="absolute bottom-full mb-2 left-0 bg-popover border border-border rounded-2xl shadow-xl p-2 flex flex-col gap-0.5 z-10 min-w-[160px] animate-in slide-in-from-bottom-2 duration-150">
      <button onClick={() => makeInputRef("image/*", "image")} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-accent text-sm text-left transition-colors active:bg-accent/80">
        <Image className="w-4 h-4 text-blue-400" /> Photo
      </button>
      <button onClick={() => makeInputRef("video/*", "video")} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-accent text-sm text-left transition-colors active:bg-accent/80">
        <Video className="w-4 h-4 text-purple-400" /> Video
      </button>
      <button onClick={() => makeInputRef("audio/*", "audio")} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-accent text-sm text-left transition-colors active:bg-accent/80">
        <Music className="w-4 h-4 text-green-400" /> Audio
      </button>
      <button onClick={() => makeInputRef("*/*", "document")} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-accent text-sm text-left transition-colors active:bg-accent/80">
        <FileText className="w-4 h-4 text-orange-400" /> Document
      </button>
      <div className="h-px bg-border mx-1 my-0.5" />
      <button onClick={() => { onLocation(); onClose(); }} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-accent text-sm text-left transition-colors active:bg-accent/80">
        <MapPin className="w-4 h-4 text-red-400" /> Location
      </button>
    </div>
  );
}

// ---------- location picker ----------

function LocationPicker({ onConfirm, onCancel }: { onConfirm: (lat: number, lng: number, name: string) => void; onCancel: () => void }) {
  const [loading, setLoading] = useState(true);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [name, setName] = useState("My Location");
  const [error, setError] = useState("");

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setLoading(false);
      },
      () => {
        setError("Could not get location. Please allow location access.");
        setLoading(false);
      },
    );
  }, []);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl p-5 w-full max-w-sm animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200">
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="w-5 h-5 text-red-400" />
          <h3 className="font-semibold text-sm">Share Location</h3>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : error ? (
          <p className="text-sm text-destructive mb-4">{error}</p>
        ) : (
          <>
            <div className="bg-muted rounded-xl p-3 mb-3 text-sm font-mono text-muted-foreground">
              {lat?.toFixed(5)}, {lng?.toFixed(5)}
            </div>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Location name (optional)"
              className="mb-4"
            />
          </>
        )}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel} className="flex-1">Cancel</Button>
          <Button onClick={() => lat != null && lng != null && onConfirm(lat, lng, name)} disabled={loading || lat == null} className="flex-1">
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------- main component ----------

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
  const { uploadFile, isUploading, uploadProgress } = useFileUpload();

  const [input, setInput] = useState("");
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editContent, setEditContent] = useState("");
  const [hoveredMessageId, setHoveredMessageId] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showStickerPanel, setShowStickerPanel] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  const { isRecording, duration, start: startRecording, stop: stopRecording, cancel: cancelRecording } = useVoiceRecorder();

  const { data: conversation, isError: convError } = useGetConversation(friendId, {
    query: { enabled: !!friendId, queryKey: ["getConversation", friendId] },
  });

  const { data: messages, isLoading } = useGetMessages(
    friendId,
    undefined,
    { query: { enabled: !!friendId, queryKey: getGetMessagesQueryKey(friendId), refetchInterval: 5000 } },
  );

  const sendMessage = useSendMessage();
  const markRead = useMarkMessagesRead();
  const editMessage = useEditMessage();
  const deleteMessage = useDeleteMessage();

  useEffect(() => {
    if (convError) {
      toast({ title: "Cannot open chat", description: "You are not friends with this user.", variant: "destructive" });
      setLocation("/");
    }
  }, [convError, setLocation, toast]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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

  const addMessageToCache = useCallback((msg: Message) => {
    queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) => {
      if (!old) return [msg];
      if (old.find((m) => m.id === msg.id)) return old;
      return [...old, msg];
    });
    queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, [friendId, queryClient]);

  // Direct socket listener scoped to this chat — the primary real-time mechanism
  useEffect(() => {
    if (!socket || !friendId || !user) return;

    const handleNewMessage = ({ message }: { message: Message }) => {
      const thisFriendId = message.senderId === user.id ? message.receiverId : message.senderId;
      if (thisFriendId !== friendId) return;
      addMessageToCache(message);
    };

    const handleMessageEdited = ({ message }: { message: Message }) => {
      const thisFriendId = message.senderId === user.id ? message.receiverId : message.senderId;
      if (thisFriendId !== friendId) return;
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) =>
        old?.map((m) => (m.id === message.id ? message : m)),
      );
    };

    const handleMessageDeleted = ({ messageId }: { messageId: number }) => {
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) =>
        old?.filter((m) => m.id !== messageId),
      );
    };

    const handleMessageRead = ({ friendId: fromFriendId }: { friendId: number }) => {
      if (fromFriendId !== friendId) return;
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) =>
        old?.map((m) => ({ ...m, isRead: true })),
      );
    };

    socket.on("new_message", handleNewMessage);
    socket.on("message_edited", handleMessageEdited);
    socket.on("message_deleted", handleMessageDeleted);
    socket.on("message_read", handleMessageRead);

    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("message_edited", handleMessageEdited);
      socket.off("message_deleted", handleMessageDeleted);
      socket.off("message_read", handleMessageRead);
    };
  }, [socket, friendId, user, addMessageToCache, queryClient]);

  const handleSend = () => {
    const content = input.trim();
    if (!content) return;
    setInput("");
    if (socket) socket.emit("typing", { toUserId: friendId, isTyping: false });

    sendMessage.mutate(
      { friendId, data: { content, messageType: "text", replyToMessageId: replyingTo?.id ?? null } },
      {
        onSuccess: addMessageToCache,
        onError: (err: any) => {
          toast({ title: "Send failed", description: err?.data?.error ?? "Error", variant: "destructive" });
        },
      },
    );
    setReplyingTo(null);
  };

  const handleSendSticker = (emoji: string) => {
    sendMessage.mutate(
      { friendId, data: { content: emoji, messageType: "text", replyToMessageId: replyingTo?.id ?? null } },
      {
        onSuccess: addMessageToCache,
        onError: (err: any) => {
          toast({ title: "Send failed", description: err?.data?.error ?? "Error", variant: "destructive" });
        },
      },
    );
    setReplyingTo(null);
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

  const handleFileUpload = async (file: File, type: "image" | "video" | "audio" | "document") => {
    try {
      const result = await uploadFile(file);
      sendMessage.mutate(
        {
          friendId,
          data: {
            content: "",
            messageType: type,
            fileUrl: result.objectPath,
            fileName: result.fileName,
            fileMimeType: result.fileMimeType,
            fileSize: result.fileSize,
            replyToMessageId: replyingTo?.id ?? null,
          },
        },
        {
          onSuccess: addMessageToCache,
          onError: (err: any) => {
            toast({ title: "Send failed", description: err?.data?.error ?? "Error", variant: "destructive" });
          },
        },
      );
      setReplyingTo(null);
    } catch (err: any) {
      toast({ title: "Upload failed", description: err?.message ?? "Could not upload file", variant: "destructive" });
    }
  };

  const handleVoiceToggle = async () => {
    if (isRecording) {
      const file = await stopRecording();
      if (file) await handleFileUpload(file, "audio");
    } else {
      const ok = await startRecording();
      if (!ok) {
        toast({ title: "Microphone unavailable", description: "Please allow microphone access.", variant: "destructive" });
      }
    }
  };

  const handleLocation = (lat: number, lng: number, name: string) => {
    sendMessage.mutate(
      {
        friendId,
        data: {
          content: "",
          messageType: "location",
          locationLat: lat,
          locationLng: lng,
          locationName: name,
          replyToMessageId: replyingTo?.id ?? null,
        },
      },
      {
        onSuccess: addMessageToCache,
        onError: (err: any) => {
          toast({ title: "Send failed", description: err?.data?.error ?? "Error", variant: "destructive" });
        },
      },
    );
    setReplyingTo(null);
    setShowLocationPicker(false);
  };

  const handleEditSave = () => {
    if (!editingMessage || !editContent.trim()) return;
    editMessage.mutate(
      { messageId: editingMessage.id, data: { content: editContent.trim() } },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) =>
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
          queryClient.setQueryData(getGetMessagesQueryKey(friendId), (old: Message[] | undefined) =>
            old?.filter(m => m.id !== messageId),
          );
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
  const busy = isUploading || sendMessage.isPending;

  return (
    <AppLayout
      title={friend?.displayName ?? "Chat"}
      showBack
      backHref="/"
      headerRight={
        friend ? (
          <Link href={`/users/${friendId}`}>
            <div className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity">
              <UserAvatar displayName={friend.displayName} avatarUrl={friend.avatarUrl} isOnline={friend.isOnline} size="sm" />
              <div className="hidden sm:block">
                <p className="text-[11px] text-muted-foreground leading-tight">
                  {friend.isOnline
                    ? <span className="text-emerald-400 font-medium">Online</span>
                    : (friend as any).lastSeen
                      ? `Last seen ${format(new Date((friend as any).lastSeen), "HH:mm")}`
                      : "Offline"}
                </p>
              </div>
            </div>
          </Link>
        ) : undefined
      }
    >
      <div className="flex flex-col h-full overflow-hidden" onClick={() => { setShowAttachMenu(false); setShowStickerPanel(false); }}>
        {/* Messages area */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-0.5">
          {isLoading && (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            </div>
          )}

          {!isLoading && messages?.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <p className="text-sm text-muted-foreground">No messages yet. Say hello! 👋</p>
            </div>
          )}

          {grouped.map(({ day, messages: dayMsgs }) => (
            <div key={day}>
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[11px] text-muted-foreground font-medium px-3 py-1 bg-muted/50 rounded-full">{day}</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              {dayMsgs.map((msg) => {
                const isMine = msg.senderId === user?.id;
                const isHovered = hoveredMessageId === msg.id;

                return (
                  <div
                    key={msg.id}
                    data-testid={`message-${msg.id}`}
                    className={`flex mb-1.5 ${isMine ? "justify-end msg-in-right" : "justify-start msg-in-left"}`}
                    onMouseEnter={() => setHoveredMessageId(msg.id)}
                    onMouseLeave={() => setHoveredMessageId(null)}
                  >
                    <div className={`flex items-end gap-1.5 max-w-[80%] sm:max-w-[65%] ${isMine ? "flex-row-reverse" : ""}`}>
                      {!isMine && (
                        <UserAvatar displayName={friend?.displayName ?? ""} avatarUrl={friend?.avatarUrl} size="sm" className="mb-0.5 flex-shrink-0" />
                      )}

                      <div className="flex flex-col">
                        <div className={`relative px-3 py-2 rounded-2xl ${
                          isPureEmoji(msg.content) && msg.messageType === "text"
                            ? "bg-transparent shadow-none border-none px-1 py-0.5"
                            : isMine
                            ? "bg-gradient-to-br from-primary to-violet-500 text-primary-foreground rounded-br-sm shadow-md shadow-primary/20"
                            : "bg-card text-foreground border border-border rounded-bl-sm shadow-sm"
                        }`}>
                          {/* Reply preview */}
                          {msg.replyToMessage && <ReplyPreview msg={msg} isMine={isMine} />}

                          {/* Content */}
                          <MessageContent msg={msg} isMine={isMine} />

                          {msg.isEdited && (
                            <span className={`text-[10px] ${isMine ? "text-primary-foreground/50" : "text-muted-foreground"} ml-1`}>(edited)</span>
                          )}

                          {/* Action buttons on hover */}
                          {isHovered && (
                            <div className={`absolute top-0 ${isMine ? "left-0 -translate-x-full pr-1.5" : "right-0 translate-x-full pl-1.5"} flex items-center gap-1`}>
                              <button
                                onClick={() => setReplyingTo(msg)}
                                className="w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-foreground transition-colors shadow-sm active:scale-95"
                                title="Reply"
                              >
                                <Reply className="w-3 h-3" />
                              </button>
                              {isMine && msg.messageType === "text" && (
                                <button
                                  data-testid={`button-edit-${msg.id}`}
                                  onClick={() => { setEditingMessage(msg); setEditContent(msg.content); }}
                                  className="w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-foreground transition-colors shadow-sm active:scale-95"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                data-testid={`button-delete-${msg.id}`}
                                onClick={() => handleDelete(msg.id, isMine)}
                                className="w-7 h-7 flex items-center justify-center rounded-lg bg-card border border-border text-muted-foreground hover:text-destructive transition-colors shadow-sm active:scale-95"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className={`flex items-center gap-1 mt-0.5 px-1 ${isMine ? "justify-end" : "justify-start"}`}>
                          <span className="text-[10px] text-muted-foreground">{formatMsgTime(msg.createdAt)}</span>
                          {isMine && (
                            msg.isRead
                              ? <CheckCheck className="w-3 h-3 text-primary" />
                              : <Check className="w-3 h-3 text-muted-foreground/60" />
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

        {/* Upload progress bar */}
        {isUploading && (
          <div className="px-4 py-2 bg-background border-t border-border">
            <div className="flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin text-primary flex-shrink-0" />
              <div className="flex-1 bg-muted rounded-full h-1.5 overflow-hidden">
                <div className="bg-gradient-to-r from-primary to-violet-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
              </div>
              <span className="text-xs text-muted-foreground w-8 text-right">{uploadProgress}%</span>
            </div>
          </div>
        )}

        {/* Reply bar */}
        {replyingTo && (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-accent/60 border-t border-border animate-in slide-in-from-bottom-1 duration-150">
            <Reply className="w-4 h-4 text-primary flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-semibold text-primary">
                {replyingTo.senderId === user?.id ? "You" : friend?.displayName ?? "Them"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {replyingTo.messageType === "text" ? replyingTo.content : `[${replyingTo.messageType}]`}
              </p>
            </div>
            <button onClick={() => setReplyingTo(null)} className="text-muted-foreground hover:text-foreground transition-colors p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Edit mode bar */}
        {editingMessage && (
          <div className="flex items-center gap-2 px-3 py-2.5 bg-accent/60 border-t border-border animate-in slide-in-from-bottom-1 duration-150">
            <Edit2 className="w-4 h-4 text-primary flex-shrink-0" />
            <p className="text-xs text-muted-foreground flex-1 truncate">Editing: {editingMessage.content}</p>
            <button onClick={() => { setEditingMessage(null); setEditContent(""); }} className="text-muted-foreground hover:text-foreground transition-colors p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Voice recording bar */}
        {isRecording && (
          <div className="flex items-center gap-3 px-4 py-3 bg-destructive/10 border-t border-destructive/20 animate-in slide-in-from-bottom-1 duration-150">
            <span className="w-2.5 h-2.5 bg-destructive rounded-full animate-pulse" />
            <span className="text-sm font-medium text-destructive flex-1">
              Recording... {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, "0")}
            </span>
            <button onClick={cancelRecording} className="text-muted-foreground hover:text-destructive text-xs px-3 py-1.5 rounded-lg border border-border transition-colors">
              Cancel
            </button>
          </div>
        )}

        {/* Input area */}
        <div className="px-3 sm:px-4 py-3 border-t border-border bg-sidebar/40 backdrop-blur flex-shrink-0">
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
            <div className="flex gap-2 items-end">
              {/* Attach menu */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 text-muted-foreground hover:text-foreground hover:bg-accent flex-shrink-0 rounded-xl transition-all active:scale-95"
                  onClick={() => { setShowAttachMenu((v) => !v); setShowStickerPanel(false); }}
                  disabled={busy || isRecording}
                  title="Attach file"
                >
                  <Paperclip className="w-4 h-4" />
                </Button>
                {showAttachMenu && (
                  <AttachMenu
                    onFile={(f, t) => { handleFileUpload(f, t); }}
                    onLocation={() => setShowLocationPicker(true)}
                    onClose={() => setShowAttachMenu(false)}
                  />
                )}
              </div>

              {/* Sticker button */}
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-10 w-10 flex-shrink-0 rounded-xl transition-all active:scale-95 ${showStickerPanel ? "text-primary bg-accent" : "text-muted-foreground hover:text-foreground hover:bg-accent"}`}
                  onClick={() => { setShowStickerPanel((v) => !v); setShowAttachMenu(false); }}
                  disabled={busy || isRecording}
                  title="Stickers"
                >
                  <Smile className="w-4 h-4" />
                </Button>
                {showStickerPanel && (
                  <StickerPanel
                    onSelect={handleSendSticker}
                    onClose={() => setShowStickerPanel(false)}
                  />
                )}
              </div>

              <Input
                value={input}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder={isRecording ? "Recording voice..." : "Message..."}
                data-testid="input-message"
                className="flex-1 bg-background rounded-xl border-border focus:border-primary transition-colors"
                disabled={isRecording || busy}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              />

              {/* Voice button */}
              <Button
                variant={isRecording ? "destructive" : "ghost"}
                size="icon"
                className={`h-10 w-10 flex-shrink-0 rounded-xl transition-all active:scale-95 ${!isRecording ? "text-muted-foreground hover:text-foreground hover:bg-accent" : ""}`}
                onClick={handleVoiceToggle}
                disabled={busy && !isRecording}
                title={isRecording ? "Send voice message" : "Record voice message"}
              >
                {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </Button>

              {/* Send button */}
              {input.trim() && (
                <Button
                  onClick={handleSend}
                  disabled={busy}
                  data-testid="button-send"
                  className="px-3 h-10 rounded-xl bg-gradient-to-r from-primary to-violet-500 hover:opacity-90 transition-all active:scale-95 shadow-md shadow-primary/20"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Location picker modal */}
      {showLocationPicker && (
        <LocationPicker
          onConfirm={handleLocation}
          onCancel={() => setShowLocationPicker(false)}
        />
      )}
    </AppLayout>
  );
}
