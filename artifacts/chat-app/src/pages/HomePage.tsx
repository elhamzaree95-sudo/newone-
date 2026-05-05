import { useListConversations, getListConversationsQueryKey } from "@workspace/api-client-react";
import { useEffect } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { formatDistanceToNow } from "date-fns";
import { MessageSquare } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export default function HomePage() {
  const { data: conversations, isLoading } = useListConversations();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Poll every 5 seconds as socket fallback
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    }, 5000);
    return () => clearInterval(interval);
  }, [queryClient]);

  return (
    <AppLayout title="Chats">
      <div className="h-full overflow-y-auto">
        {isLoading && (
          <div className="space-y-1 p-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-3 rounded-lg">
                <div className="w-10 h-10 rounded-full bg-muted animate-pulse flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-muted rounded animate-pulse w-32" />
                  <div className="h-3 bg-muted rounded animate-pulse w-48" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && (!conversations || conversations.length === 0) && (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-16">
            <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center mb-4">
              <MessageSquare className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="font-semibold text-foreground mb-1">No conversations yet</h3>
            <p className="text-sm text-muted-foreground max-w-xs">
              Find friends to chat with. Search for people and send a friend request.
            </p>
            <Link href="/search">
              <button
                data-testid="button-find-friends"
                className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
              >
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
                  className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-accent cursor-pointer transition-colors group"
                >
                  <UserAvatar
                    displayName={conv.user.displayName}
                    avatarUrl={conv.user.avatarUrl}
                    isOnline={conv.user.isOnline}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-medium text-foreground text-sm truncate">{conv.user.displayName}</span>
                      {conv.lastMessageAt && (
                        <span className="text-xs text-muted-foreground flex-shrink-0 ml-2">
                          {formatDistanceToNow(new Date(conv.lastMessageAt), { addSuffix: false })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground truncate">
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
                          className="ml-2 min-w-5 h-5 bg-primary text-primary-foreground text-xs font-bold rounded-full flex items-center justify-center px-1 flex-shrink-0"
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
