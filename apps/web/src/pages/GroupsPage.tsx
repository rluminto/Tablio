import { useMutation, useQuery } from "@apollo/client";
import { CheckCircle, Clock, Plus, Receipt, UserMinus, UserPlus, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import CurrencySelect from "../components/ui/CurrencySelect";
import EmptyState from "../components/ui/EmptyState";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import PageHeader from "../components/ui/PageHeader";
import { useToast } from "../components/ui/Toast";
import { CREATE_BILL } from "../graphql/bill";
import { ADD_GROUP_MEMBER, CREATE_GROUP, CREATE_GROUP_INVITE, GROUPS_QUERY, JOIN_GROUP, REMOVE_GROUP_MEMBER } from "../graphql/groups";
import { useAuth } from "../lib/auth-context";
import { DEFAULT_CURRENCY } from "../lib/currency";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { Group } from "../types/group";

export default function GroupsPage() {
  useDocumentTitle("Groups");
  const [name, setName] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteGroupId, setInviteGroupId] = useState<string | null>(null);
  const [groupBillCurrencies, setGroupBillCurrencies] = useState<Record<string, string>>({});
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [issuedInvite, setIssuedInvite] = useState<{ groupId: string; code: string } | null>(null);
  const { user } = useAuth();
  const { addToast } = useToast();
  const { ask, dialogProps } = useConfirm();
  const navigate = useNavigate();

  const { data, loading, error, refetch } = useQuery<{ groups: Group[] }>(GROUPS_QUERY, { fetchPolicy: "cache-and-network" });
  const [createGroup, { loading: creating }] = useMutation(CREATE_GROUP, { onCompleted: () => refetch() });
  const [addMember, { loading: inviting }] = useMutation(ADD_GROUP_MEMBER, { onCompleted: () => refetch() });
  const [removeMember] = useMutation(REMOVE_GROUP_MEMBER, { onCompleted: () => refetch() });
  const [createInvite, { loading: creatingInvite }] = useMutation<{ createGroupInvite: string }>(CREATE_GROUP_INVITE);
  const [joinGroup, { loading: joining }] = useMutation<{ joinGroup: { id: string; name: string } }>(JOIN_GROUP);
  const [createBill, { loading: creatingBill }] = useMutation<{ createBill: { id: string } }>(CREATE_BILL, {
    onCompleted: (result) => {
      addToast("success", "Bill created for group!");
      navigate(`/bill/${result.createBill.id}`);
    },
    onError: (err) => addToast("error", normalizeError(err)),
  });

  const groups = data?.groups ?? [];
  const meId = user?.id ?? null;
  const canManage = (group: Group) => group.members.some((member) =>
    member.user.id === meId && (member.role === "OWNER" || member.role === "ADMIN"),
  );
  const managedGroups = groups.filter(canManage);

  const handleCreate = async () => {
    if (!name.trim()) {
      addToast("error", "Group name is required");
      return;
    }
    try {
      await createGroup({ variables: { input: { name: name.trim() } } });
      setName("");
      addToast("success", "Group created!");
    } catch (err) {
      addToast("error", normalizeError(err));
    }
  };

  const handleInvite = async () => {
    if (!inviteGroupId || !inviteName.trim()) {
      addToast("error", "Pick a group and enter a name");
      return;
    }
    try {
      await addMember({ variables: { input: { groupId: inviteGroupId, displayName: inviteName.trim() } } });
      setInviteName("");
      addToast("success", "Member added!");
    } catch (err) {
      addToast("error", normalizeError(err));
    }
  };

  const handleJoinGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    setJoinError(null);
    const code = joinCode.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
      setJoinError("Enter the invite code exactly as it was shared.");
      return;
    }
    try {
      const { data } = await joinGroup({ variables: { code } });
      await refetch();
      setJoinCode("");
      if (data) addToast("success", `Joined ${data.joinGroup.name}!`);
    } catch (err) {
      setJoinError(normalizeError(err));
    }
  };

  const handleCreateInvite = async (groupId: string) => {
    try {
      const { data } = await createInvite({ variables: { groupId } });
      if (data) setIssuedInvite({ groupId, code: data.createGroupInvite });
    } catch (err) {
      addToast("error", normalizeError(err));
    }
  };

  const handleRemove = async (groupId: string, memberId: string) => {
    ask({
      title: "Remove member?",
      description: "This person will be removed from the group.",
      confirmLabel: "Remove",
      variant: "danger",
      onConfirm: async () => {
        try {
          await removeMember({ variables: { input: { groupId, memberId } } });
          addToast("info", "Member removed");
        } catch (err) {
          addToast("error", normalizeError(err));
        }
      },
    });
  };

  const handleCreateGroupBill = (groupId: string, groupName: string) => {
    const currency = groupBillCurrencies[groupId] ?? DEFAULT_CURRENCY;

    createBill({
      variables: {
        input: {
          title: `${groupName} bill`,
          currency,
          groupId,
          roundingStrategy: "CENT",
        },
      },
    });
  };

  const groupedMembers = useMemo(() => {
    return groups.map((group) => ({
      ...group,
      members: [...group.members].sort((a, b) => (a.displayName ?? a.user.name ?? "").localeCompare(b.displayName ?? b.user.name ?? "")),
    }));
  }, [groups]);

  return (
    <Layout>
      <div className="detail">
        <PageHeader
          eyebrow="Groups"
          title="Organize recurring splits"
          description="Create groups for trips, roommates, teams, and the people who keep ending up on the same bills."
        />

        <div className="detail-grid">
          <Card title="Create a group">
            <div className="stack">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Weekend trip"
                maxLength={80}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                aria-label="Group name"
              />
              <Button type="button" variant="primary" onClick={handleCreate} disabled={creating}>
                <UserPlus size={16} />
                {creating ? "Creating..." : "Create group"}
              </Button>
            </div>
          </Card>

          <Card title="Add a guest">
            <div className="stack">
              <select value={inviteGroupId ?? ""} onChange={(e) => setInviteGroupId(e.target.value || null)} aria-label="Select group">
                <option value="">Select a group</option>
                {managedGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Member name (e.g. Alex)"
                maxLength={80}
                onKeyDown={(e) => e.key === "Enter" && handleInvite()}
                aria-label="Member name"
              />
              <Button type="button" variant="secondary" onClick={handleInvite} disabled={inviting || !managedGroups.length}>
                {inviting ? "Adding..." : "Add member"}
              </Button>
            </div>
          </Card>
        </div>

        <Card
          title="Your groups"
          badge={<Badge tone="info">{groups.length}</Badge>}
        >
          {!user?.isDemo && (
            <form className="group-join-form" onSubmit={handleJoinGroup} noValidate>
              <div className="field">
                <label htmlFor="group-invite-code">Group invite code</label>
                <input
                  id="group-invite-code"
                  value={joinCode}
                  onChange={(event) => { setJoinCode(event.target.value); setJoinError(null); }}
                  placeholder="Paste a code to join a group"
                  aria-invalid={!!joinError}
                  aria-describedby={joinError ? "group-invite-error" : undefined}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={joining}
                />
                {joinError && <p id="group-invite-error" className="hint error" role="alert">{joinError}</p>}
              </div>
              <Button type="submit" variant="secondary" disabled={joining}>
                {joining ? "Joining…" : "Join group"}
              </Button>
            </form>
          )}
          {loading && !groups.length && <LoadingSpinner message="Loading groups..." />}
          {error && (
            <div className="error-box" role="alert">
              <p>{error.message}</p>
              <Button variant="secondary" onClick={() => refetch()}>Try again</Button>
            </div>
          )}
          {!error && !loading && groups.length === 0 && (
            <EmptyState
              icon={Users}
              title="No groups yet"
              description="Create one to get started organizing your recurring splits."
            />
          )}
          <div className="stack">
            {groupedMembers.map((group) => (
              <div className="group-card" key={group.id}>
                <div className="group-card-header">
                  <div className="group-avatar">{group.name.charAt(0).toUpperCase()}</div>
                  <div className="group-card-info">
                    <span className="group-card-name">{group.name}</span>
                    <div className="group-card-meta">
                      <span className="chip">{group.members.length} {group.members.length === 1 ? "member" : "members"}</span>
                      <span className="chip">{group.bills?.length ?? 0} {group.bills?.length === 1 ? "bill" : "bills"}</span>
                    </div>
                  </div>
                </div>

                {/* Group bills */}
                {group.bills && group.bills.length > 0 && (
                  <div className="group-bills">
                    <p className="group-section-label">Bills</p>
                    <div className="group-bill-list">
                      {group.bills.map((bill) => {
                        const isSettled = bill.status === "FINALIZED";
                        return (
                          <Link
                            key={bill.id}
                            to={`/bill/${bill.id}`}
                            className="group-bill-row"
                          >
                            <Receipt size={14} className="group-bill-icon" />
                            <div className="group-bill-info">
                              <span className="group-bill-title">{bill.title}</span>
                              <span className="group-bill-meta">
                                {bill.participants.length} {bill.participants.length === 1 ? "person" : "people"} · {bill.currency}
                              </span>
                            </div>
                            <span className={`chip ${isSettled ? "finalized" : ""} chip-sm`}>
                              {isSettled
                                ? <><CheckCircle size={10} /> Settled</>
                                : <><Clock size={10} /> {bill.status === "DRAFT" ? "Draft" : "Open"}</>}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Members */}
                <div className="group-members">
                  <p className="group-section-label">Members</p>
                  <div className="participants-list">
                    {group.members.map((member) => {
                      const label = member.displayName ?? member.user.name ?? "Unknown";
                      const isOwner = group.ownerId === member.user.id || member.role === "OWNER";
                      const canRemove = meId && group.ownerId === meId && !isOwner;
                      return (
                        <div className="participant-row" key={member.id}>
                          <div className="participant-avatar">
                            {label.charAt(0).toUpperCase()}
                          </div>
                          <div className="participant-info">
                            <span className="participant-name">{label}</span>
                            {isOwner && <span className="payer-badge">Owner</span>}
                          </div>
                          {canRemove && (
                            <button
                              type="button"
                              className="ghost small icon-btn danger"
                              onClick={() => handleRemove(group.id, member.id)}
                              title="Remove member"
                              aria-label={`Remove ${label} from group`}
                            >
                              <UserMinus size={14} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {!user?.isDemo && canManage(group) && (
                  <div className="group-invite">
                    <Button type="button" variant="secondary" onClick={() => handleCreateInvite(group.id)} disabled={creatingInvite}>
                      {issuedInvite?.groupId === group.id ? "Replace invite code" : "Create invite code"}
                    </Button>
                    {issuedInvite?.groupId === group.id && (
                      <label className="field">
                        <span>Share this code within seven days</span>
                        <input
                          readOnly
                          value={issuedInvite.code}
                          onFocus={(event) => event.currentTarget.select()}
                          aria-label={`Invite code for ${group.name}`}
                        />
                      </label>
                    )}
                  </div>
                )}

                {/* Create bill for group */}
                <div className="group-card-footer">
                  <CurrencySelect
                    value={groupBillCurrencies[group.id] ?? DEFAULT_CURRENCY}
                    onChange={(currency) =>
                      setGroupBillCurrencies((previous) => ({
                        ...previous,
                        [group.id]: currency,
                      }))
                    }
                    ariaLabel={`Currency for ${group.name} bill`}
                    disabled={creatingBill}
                    compact
                  />
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => handleCreateGroupBill(group.id, group.name)}
                    disabled={creatingBill}
                  >
                    <Plus size={14} /> New bill for this group
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <ConfirmDialog {...dialogProps} />
    </Layout>
  );
}

function normalizeError(err: unknown): string {
  if (!err) return "Something went wrong. Please try again.";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return "Something went wrong. Please try again.";
}
