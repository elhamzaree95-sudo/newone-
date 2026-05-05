import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { Message, ConversationSummary } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMessagesQueryKey, getListConversationsQueryKey, getListFriendsQueryKey } from "@workspace/api-client-react";

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  typingUsers: Set<number>;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Set<number>>(new Set());
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!token || !user) return;

    const newSocket = io({
      path: "/socket.io",
      auth: { token }
    });

    newSocket.on("connect", () => {
      setIsConnected(true);
      newSocket.emit("authenticate", token);
    });

    newSocket.on("disconnect", () => {
      setIsConnected(false);
    });

    newSocket.on("new_message", ({ message }: { message: Message }) => {
      const friendId = message.senderId === user.id ? message.receiverId : message.senderId;
      
      // Update messages cache if it exists
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (oldData: Message[] | undefined) => {
        if (!oldData) return oldData;
        if (oldData.find(m => m.id === message.id)) return oldData; // deduplicate
        return [...oldData, message];
      });

      // Update conversation list cache if it exists
      queryClient.setQueryData(getListConversationsQueryKey(), (oldData: ConversationSummary[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.map(conv => {
          if (conv.friendId === friendId) {
            return {
              ...conv,
              lastMessage: message.content,
              lastMessageAt: message.createdAt,
              lastMessageSenderId: message.senderId,
              unreadCount: message.senderId !== user.id && !message.isRead ? (conv.unreadCount || 0) + 1 : conv.unreadCount
            };
          }
          return conv;
        }).sort((a, b) => {
          const dateA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const dateB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return dateB - dateA;
        });
      });
    });

    newSocket.on("message_read", ({ friendId }: { friendId: number }) => {
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (oldData: Message[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.map(m => ({ ...m, isRead: true }));
      });
    });

    newSocket.on("typing", ({ userId, isTyping }: { userId: number, isTyping: boolean }) => {
      setTypingUsers(prev => {
        const next = new Set(prev);
        if (isTyping) next.add(userId);
        else next.delete(userId);
        return next;
      });
    });

    newSocket.on("user_online", ({ userId }: { userId: number }) => {
      // update friends list cache
      queryClient.setQueryData(getListFriendsQueryKey(), (old: any) => {
        if (!old) return old;
        return old.map((f: any) => f.user.id === userId ? { ...f, user: { ...f.user, isOnline: true } } : f);
      });
    });

    newSocket.on("user_offline", ({ userId }: { userId: number }) => {
      queryClient.setQueryData(getListFriendsQueryKey(), (old: any) => {
        if (!old) return old;
        return old.map((f: any) => f.user.id === userId ? { ...f, user: { ...f.user, isOnline: false } } : f);
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token, user, queryClient]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, typingUsers }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
}
