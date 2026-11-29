import { useMutation, useQuery } from "@apollo/client";
import { CheckIcon as Check } from "@phosphor-icons/react/dist/csr/Check";
import { EnvelopeSimpleIcon as Mail } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { UserMinusIcon as UserMinus } from "@phosphor-icons/react/dist/csr/UserMinus";
import { UserPlusIcon as UserPlus } from "@phosphor-icons/react/dist/csr/UserPlus";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/csr/Users";
import { XIcon as X } from "@phosphor-icons/react/dist/csr/X";
import { useState } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import PageHeader from "../components/ui/PageHeader";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../lib/auth-context";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import {
  FRIENDS_QUERY,
  PENDING_REQUESTS_QUERY,
  REMOVE_FRIEND,
  RESPOND_FRIEND_REQUEST,
  SEND_FRIEND_REQUEST,
} from "../graphql/friends";

interface User {
  id: string;
  email: string;
  name: string | null;
}

interface Friend {
  id: string;
  userId: string;
  friendUserId: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  user: User;
  friend: User;
  createdAt: string;
}

export default function FriendsPage() {
  useDocumentTitle("Friends");
  const [email, setEmail] = useState("");
  const { user } = useAuth();
  const { addToast } = useToast();
  const { ask, dialogProps } = useConfirm();

  const { data: friendsData, loading: friendsLoading, error: friendsError, refetch: refetchFriends } = useQuery(FRIENDS_QUERY, {
    fetchPolicy: "cache-and-network",
    skip: user?.isDemo,
  });

  const { data: pendingData, error: pendingError, refetch: refetchPending } = useQuery(PENDING_REQUESTS_QUERY, {
    fetchPolicy: "cache-and-network",
    skip: user?.isDemo,
  });

  const [sendRequest, { loading: sending }] = useMutation(SEND_FRIEND_REQUEST);
  const [respondRequest] = useMutation(RESPOND_FRIEND_REQUEST);
  const [removeFriend] = useMutation(REMOVE_FRIEND);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const friends = (friendsData?.friends ?? []) as Friend[];
  const pendingRequests = (pendingData?.pendingFriendRequests ?? []) as Friend[];
  const me = friendsData?.me;

  const handleSendRequest = async () => {
    if (!email.trim()) {
      addToast("error", "Email is required");
      return;
    }

    try {
      await sendRequest({ variables: { input: { email: email.trim() } } });
      setEmail("");
      addToast("success", "Friend request sent!");
      refetchFriends();
    } catch (err: unknown) {
      addToast("error", err instanceof Error ? err.message : "Failed to send request");
    }
  };

  const handleRespond = async (friendshipId: string, accept: boolean) => {
    setRespondingId(friendshipId);
    try {
      await respondRequest({ variables: { input: { friendshipId, accept } } });
      addToast("success", accept ? "Friend request accepted!" : "Friend request declined");
      refetchFriends();
      refetchPending();
    } catch (err: unknown) {
      addToast("error", err instanceof Error ? err.message : "Failed to respond");
    } finally {
      setRespondingId(null);
    }
  };

  const handleRemove = async (friendshipId: string) => {
    ask({
      title: "Remove friend?",
      description: "This will remove the friendship. You can always add them back later.",
      confirmLabel: "Remove",
      variant: "danger",
      onConfirm: async () => {
        try {
          await removeFriend({ variables: { friendshipId } });
          addToast("info", "Friend removed");
          refetchFriends();
        } catch (err: unknown) {
          addToast("error", err instanceof Error ? err.message : "Failed to remove friend");
        }
      },
    });
  };

  const getFriendUser = (friendship: Friend): User => {
    if (me && friendship.userId === me.id) {
      return friendship.friend;
    }
    return friendship.user;
  };

  if (user?.isDemo) {
    return (
      <Layout>
        <EmptyState
          icon={Users}
          title="Try splitting with guests"
          description="Friend requests need a registered account. You can add named guests to any demo group or bill."
          action={<Link to="/groups" className="empty-action">View demo groups</Link>}
        />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="detail">
        <PageHeader
          eyebrow="Social"
          title="Friends"
          description="Keep the people you split with close, approve requests quickly, and start future bills without retyping names."
        />

        <div className="detail-grid">
          <Card title="Add Friend" subtitle="Send a friend request by email">
            <div className="stack">
              <div className="input-with-icon">
                <Mail size={18} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSendRequest()}
                  placeholder="friend@example.com"
                  aria-label="Friend's email address"
                />
              </div>
              <Button
                type="button"
                variant="primary"
                onClick={handleSendRequest}
                disabled={sending}
              >
                <UserPlus size={16} />
                {sending ? "Sending..." : "Send Request"}
              </Button>
            </div>
          </Card>

          {pendingRequests.length > 0 && (
            <Card
              title="Pending Requests"
              badge={<Badge tone="warning">{pendingRequests.length}</Badge>}
            >
              <div className="stack">
                {pendingRequests.map((req) => (
                  <div key={req.id} className="friend-row">
                    <div className="participant-avatar">
                      {(req.user.name || req.user.email).charAt(0).toUpperCase()}
                    </div>
                    <div className="friend-info">
                      <span className="friend-name">{req.user.name || req.user.email}</span>
                      <span className="friend-email">{req.user.email}</span>
                    </div>
                    <div className="friend-actions">
                      <button
                        type="button"
                        className="ghost small"
                        onClick={() => handleRespond(req.id, true)}
                        disabled={respondingId === req.id}
                        title="Accept"
                        aria-label="Accept friend request"
                      >
                        <Check size={16} />
                      </button>
                      <button
                        type="button"
                        className="ghost small danger"
                        onClick={() => handleRespond(req.id, false)}
                        disabled={respondingId === req.id}
                        title="Decline"
                        aria-label="Decline friend request"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {pendingError && (
            <Card title="Pending Requests">
              <div className="error-box compact" role="alert">
                <p>{pendingError.message}</p>
                <Button variant="secondary" onClick={() => refetchPending()}>Try again</Button>
              </div>
            </Card>
          )}

          <Card
            title="Your Friends"
            badge={<Badge tone="info">{friends.length}</Badge>}
          >
            {friendsLoading && !friends.length && (
              <div className="route-loading" role="status" aria-label="Loading friends"><Skeleton /><Skeleton /></div>
            )}
            {friendsError && (
              <div className="error-box" role="alert">
                <p>{friendsError.message}</p>
                <Button variant="secondary" onClick={() => refetchFriends()}>Try again</Button>
              </div>
            )}
            {!friendsError && !friendsLoading && friends.length === 0 && (
              <EmptyState
                icon={Users}
                title="No friends yet"
                description="Add someone by email to start splitting bills together!"
              />
            )}
            <div className="stack">
              {friends.map((f) => {
                const friendUser = getFriendUser(f);
                return (
                  <div key={f.id} className="friend-row">
                    <div className="participant-avatar">
                      {(friendUser.name || friendUser.email).charAt(0).toUpperCase()}
                    </div>
                    <div className="friend-info">
                      <span className="friend-name">{friendUser.name || friendUser.email}</span>
                      <span className="friend-email">{friendUser.email}</span>
                    </div>
                    <button
                      type="button"
                      className="ghost small danger icon-btn"
                      onClick={() => handleRemove(f.id)}
                      title="Remove friend"
                      aria-label={`Remove ${friendUser.name || friendUser.email}`}
                    >
                      <UserMinus size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
      <ConfirmDialog {...dialogProps} />
    </Layout>
  );
}
