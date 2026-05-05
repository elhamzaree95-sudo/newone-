import { useParams, useLocation } from "wouter";
import {
  useGetUserById,
  getGetUserByIdQueryKey,
  useSendFriendRequest,
  useRemoveFriend,
  useBlockUser,
  useUnblockUser,
  getListFriendsQueryKey,
  getListIncomingRequestsQueryKey,
  getListOutgoingRequestsQueryKey,
  getListBlockedQueryKey,
  useListFriends,
  useListOutgoingRequests,
  useListBlocked,
  useListIncomingRequests,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { UserPlus, MessageSquare, UserMinus, ShieldBan, ShieldCheck, Loader2, Clock } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

export default function UserProfilePage() {
  const params = useParams<{ userId: string }>();
  const userId = parseInt(params.userId ?? "0", 10);
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: profile, isLoading } = useGetUserById(userId, {
    query: { enabled: !!userId, queryKey: getGetUserByIdQueryKey(userId) },
  });

  const { data: friends } = useListFriends();
  const { data: incoming } = useListIncomingRequests();
  const { data: outgoing } = useListOutgoingRequests();
  const { data: blocked } = useListBlocked();

  const isFriend = friends?.some((f) => f.user.id === userId) ?? false;
  const hasSentRequest = outgoing?.some((r) => r.toUser.id === userId) ?? false;
  const hasReceivedRequest = incoming?.some((r) => r.fromUser.id === userId) ?? false;
  const isBlocked = blocked?.some((b) => b.blockedUser.id === userId) ?? false;
  const outgoingRequest = outgoing?.find((r) => r.toUser.id === userId);
  const incomingRequest = incoming?.find((r) => r.fromUser.id === userId);

  const sendRequest = useSendFriendRequest();
  const removeFriend = useRemoveFriend();
  const blockUser = useBlockUser();
  const unblockUser = useUnblockUser();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListFriendsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListIncomingRequestsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListOutgoingRequestsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListBlockedQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetUserByIdQueryKey(userId) });
  };

  const handleSend = () => {
    sendRequest.mutate(
      { data: { toUserId: userId } },
      {
        onSuccess: () => { toast({ title: "Friend request sent" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  const handleRemove = () => {
    removeFriend.mutate(
      { friendId: userId },
      {
        onSuccess: () => { toast({ title: "Friend removed" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  const handleBlock = () => {
    blockUser.mutate(
      { data: { userId } },
      {
        onSuccess: () => { toast({ title: "User blocked" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  const handleUnblock = () => {
    unblockUser.mutate(
      { blockedId: userId },
      {
        onSuccess: () => { toast({ title: "User unblocked" }); invalidate(); },
        onError: (err: any) => toast({ title: "Error", description: err?.data?.error, variant: "destructive" }),
      },
    );
  };

  if (isLoading) {
    return (
      <AppLayout title="Profile" showBack backHref="/">
        <div className="flex items-center justify-center h-full">
          <Loader2 className="w-5 h-5 text-primary animate-spin" />
        </div>
      </AppLayout>
    );
  }

  if (!profile) {
    return (
      <AppLayout title="Profile" showBack backHref="/">
        <div className="flex items-center justify-center h-full">
          <p className="text-muted-foreground text-sm">User not found</p>
        </div>
      </AppLayout>
    );
  }

  if (me?.id === userId) {
    return (
      <AppLayout title="Profile" showBack backHref="/">
        <div className="flex items-center justify-center h-full">
          <Link href="/profile"><Button>View your profile</Button></Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={profile.displayName} showBack backHref="/">
      <div className="h-full overflow-y-auto">
        <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
          {/* Profile card */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex flex-col items-center text-center">
              <UserAvatar displayName={profile.displayName} avatarUrl={profile.avatarUrl} isOnline={profile.isOnline} size="lg" className="mb-3" />
              <h2 className="text-xl font-bold text-foreground">{profile.displayName}</h2>
              <p className="text-sm text-muted-foreground">@{profile.username}</p>
              {profile.statusText && <p className="text-sm text-foreground/70 mt-2">{profile.statusText}</p>}
              <p className="text-xs text-muted-foreground mt-2">
                {profile.isOnline ? (
                  <span className="text-emerald-500 font-medium">Online</span>
                ) : profile.lastSeen ? (
                  `Last seen ${format(new Date(profile.lastSeen), "MMM d, HH:mm")}`
                ) : "Offline"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Joined {format(new Date(profile.createdAt), "MMMM yyyy")}
              </p>
            </div>
          </div>

          {/* Actions */}
          {!isBlocked && (
            <div className="space-y-2">
              {isFriend && (
                <Link href={`/chat/${userId}`}>
                  <Button className="w-full" data-testid="button-message-user">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Send message
                  </Button>
                </Link>
              )}
              {!isFriend && !hasSentRequest && !hasReceivedRequest && (
                <Button className="w-full" onClick={handleSend} disabled={sendRequest.isPending} data-testid="button-add-friend">
                  <UserPlus className="w-4 h-4 mr-2" />
                  Add friend
                </Button>
              )}
              {hasSentRequest && (
                <Button variant="secondary" className="w-full" disabled data-testid="button-request-pending">
                  <Clock className="w-4 h-4 mr-2" />
                  Request sent
                </Button>
              )}
              {hasReceivedRequest && (
                <Button className="w-full" data-testid="button-accept-request">
                  <UserPlus className="w-4 h-4 mr-2" />
                  Accept friend request
                </Button>
              )}
              {isFriend && (
                <Button variant="outline" className="w-full" onClick={handleRemove} disabled={removeFriend.isPending} data-testid="button-remove-friend">
                  <UserMinus className="w-4 h-4 mr-2" />
                  Remove friend
                </Button>
              )}
            </div>
          )}

          {/* Block / Unblock */}
          {isBlocked ? (
            <Button variant="outline" className="w-full" onClick={handleUnblock} disabled={unblockUser.isPending} data-testid="button-unblock">
              <ShieldCheck className="w-4 h-4 mr-2" />
              Unblock
            </Button>
          ) : (
            <Button variant="destructive" className="w-full" onClick={handleBlock} disabled={blockUser.isPending} data-testid="button-block">
              <ShieldBan className="w-4 h-4 mr-2" />
              Block user
            </Button>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
