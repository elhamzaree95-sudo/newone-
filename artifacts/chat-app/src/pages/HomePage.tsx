import { useListConversations, getListConversationsQueryKey } from "@workspace/api-client-react";
import { useEffect } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { formatDistanceToNow } from "date-fns";
import { Zap, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export default function HomePage() {
  const { data: conversations, isLoading } = useListConversations();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Poll every 10 seconds as socket fallback
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    }, 10000);
    return () => clearInterval(interval);
  }, [queryClient]);

  return (
    <AppLayout title="Chats">
      <div className="h-full overflow-y-auto">
        {isLoading && (
          <div className="space-y-0.5 p-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-3.5 rounded-xl">
                <div className="w-10 h-10 rounded-full bg-muted animate-pulse flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-muted rounded-lg animate-pulse" style={{ width: `${50 + (i % 3) * 20}px` }} />
                  <div className="h-3 bg-muted rounded-lg animate-pulse" style={{ width: `${100 + (i % 4) * 30}px` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && (!conversations || conversations.length === 0) && (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-16">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-primary/20 to-violet-500/20 flex items-center justify-center mb-5 ring-1 ring-border">
              <Zap className="w-9 h-9 text-primary" />
            </div>
            <h3 className="font-semibold text-foreground mb-1.5 text-lg">No conversations yet</h3>
            <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
              Find friends to chat with. Search for people and send a friend request.
            </p>
            <Link href="/search">
              <button
                data-testid="button-find-friends"
                className="mt-5 px-5 py-2.5 bg-gradient-to-r from-primary to-violet-500 text-white rounded-xl text-sm font-medium hover:opacity-90 transition-all active:scale-95 shadow-lg shadow-primary/20 flex items-center gap-2"
              >
                <Search className="w-4 h-4" />
                Find friends
              </button>
            </Link>
          </div>
        )}

        {!isLoading && conversations && conversations.length > 0 && (
          <div className="p-2 space-y-0.5">
            {conversations.map((conv) => (
              <Link key={conv.friendId} href={`/chat/${conv.friendId}`}>
                <div
                  data-testid={`conversation-item-${conv.friendId}`}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-accent cursor-pointer transition-all duration-150 active:bg-accent/80 group"
                >
                  <UserAvatar
                    displayName={conv.user.displayName}
                    avatarUrl={conv.user.avatarUrl}
                    isOnline={conv.user.isOnline}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`font-medium text-sm truncate ${conv.unreadCount > 0 ? "text-foreground font-semibold" : "text-foreground"}`}>
                        {conv.user.displayName}
                      </span>
                      {conv.lastMessageAt && (
                        <span className="text-[11px] text-muted-foreground flex-shrink-0 ml-2">
                          {formatDistanceToNow(new Date(conv.lastMessageAt), { addSuffix: false })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <p className={`text-xs truncate ${conv.unreadCount > 0 ? "text-foreground/80" : "text-muted-foreground"}`}>
                        {conv.lastMessage ? (
                          <>
                            {conv.lastMessageSenderId === user?.id && (
                              <span className="text-primary/70">You: </span>
                            )}
                            {conv.lastMessage}
                          </>
                        ) : (
                          <span className="italic">No messages yet</span>
                        )}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span
                          data-testid={`unread-badge-${conv.friendId}`}
                          className="ml-2 min-w-5 h-5 bg-primary text-primary-foreground text-xs font-bold rounded-full flex items-center justify-center px-1.5 flex-shrink-0 shadow-sm animate-in zoom-in-75 duration-200"
                        >
                          {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
