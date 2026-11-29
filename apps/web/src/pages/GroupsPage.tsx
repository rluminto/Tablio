import { useMutation, useQuery } from "@apollo/client";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { UserMinusIcon as UserMinus } from "@phosphor-icons/react/dist/csr/UserMinus";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/csr/Users";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Layout from "../components/layout/Layout";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import BillStatus from "../components/ui/BillStatus";
import ConfirmDialog, { useConfirm } from "../components/ui/ConfirmDialog";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import PageHeader from "../components/ui/PageHeader";
import { useToast } from "../components/ui/Toast";
import { ADD_GROUP_MEMBER, CREATE_GROUP, CREATE_GROUP_INVITE, GROUP_DETAIL_QUERY, GROUPS_QUERY, JOIN_GROUP, REMOVE_GROUP_MEMBER } from "../graphql/groups";
import { useAuth } from "../lib/auth-context";
import { formatCurrency } from "../lib/currency";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { Group } from "../types/group";

const GROUPS_PAGE_SIZE = 20;
const MEMBERS_PAGE_SIZE = 12;
type GroupRow = Pick<Group, "id" | "name" | "memberCount" | "billCount"> & { lastActivityAt: string };
type GroupSort = "RECENT_ACTIVITY" | "NAME" | "NEWEST";
const activityDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function groupMeta(group: Pick<GroupRow, "memberCount" | "billCount">) {
  return `${group.memberCount} ${group.memberCount === 1 ? "member" : "members"} · ${group.billCount} ${group.billCount === 1 ? "bill" : "bills"}`;
}

export default function GroupsPage() {
  useDocumentTitle("Groups");
  const [name, setName] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("group") || "";
  const [search, setSearch] = useState("");
  const [querySearch, setQuerySearch] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<GroupSort>("RECENT_ACTIVITY");
  const [memberPage, setMemberPage] = useState(0);
  const [form, setForm] = useState<"create" | "join" | null>(null);

  useEffect(() => {
    const normalized = search.trim();
    if (normalized === querySearch) return;
    const timer = window.setTimeout(() => { setQuerySearch(normalized); setPage(0); }, 250);
    return () => window.clearTimeout(timer);
  }, [querySearch, search]);

  useEffect(() => {
    setMemberPage(0);
    setInviteName("");
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }, [selectedId]);
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [issuedInvite, setIssuedInvite] = useState<{ groupId: string; code: string } | null>(null);
  const { user } = useAuth();
  const { addToast } = useToast();
  const { ask, dialogProps } = useConfirm();
  const navigate = useNavigate();

  const { data, loading, error, refetch } = useQuery<{ groups: GroupRow[] }>(GROUPS_QUERY, {
    variables: { limit: GROUPS_PAGE_SIZE + 1, offset: page * GROUPS_PAGE_SIZE, ...(sort !== "RECENT_ACTIVITY" && { sort }), ...(querySearch && { search: querySearch }) },
    fetchPolicy: "cache-and-network",
  });
  const detail = useQuery<{ group: Group | null }>(GROUP_DETAIL_QUERY, {
    variables: { id: selectedId }, skip: !selectedId, fetchPolicy: "cache-and-network",
  });
  const group = detail.data?.group;
  const [createGroup, { loading: creating }] = useMutation<{ createGroup: { id: string } }>(CREATE_GROUP);
  const [addMember, { loading: inviting }] = useMutation(ADD_GROUP_MEMBER);
  const [removeMember] = useMutation(REMOVE_GROUP_MEMBER);
  const [createInvite, { loading: creatingInvite }] = useMutation<{ createGroupInvite: string }>(CREATE_GROUP_INVITE);
  const [joinGroup, { loading: joining }] = useMutation<{ joinGroup: { id: string; name: string } }>(JOIN_GROUP);

  const groups = data?.groups ?? [];
  const meId = user?.id ?? null;
  const canManage = group?.members.some((member) =>
    member.user.id === meId && (member.role === "OWNER" || member.role === "ADMIN"),
  );
  const members = [...(group?.members ?? [])].sort((a, b) =>
    (a.displayName ?? a.user.name ?? "").localeCompare(b.displayName ?? b.user.name ?? ""),
  );

  function openGroup(id: string) {
    setForm(null);
    setParams({ group: id });
  }

  async function refreshGroup() {
    await Promise.all([refetch(), detail.refetch()]);
  }

  const handleCreate = async () => {
    if (!name.trim()) {
      addToast("error", "Group name is required");
      return;
    }
    try {
      const result = await createGroup({ variables: { input: { name: name.trim() } } });
      void refetch();
      if (result.data) openGroup(result.data.createGroup.id);
      setName("");
      addToast("success", "Group created!");
    } catch (err) {
      addToast("error", normalizeError(err));
    }
  };

  const handleInvite = async () => {
    if (!group || !inviteName.trim()) {
      addToast("error", "Enter a guest name");
      return;
    }
    try {
      await addMember({ variables: { input: { groupId: group.id, displayName: inviteName.trim() } } });
      await refreshGroup();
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
      if (data) { openGroup(data.joinGroup.id); addToast("success", `Joined ${data.joinGroup.name}!`); }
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
          await refreshGroup();
          setMemberPage(0);
          addToast("info", "Member removed");
        } catch (err) {
          addToast("error", normalizeError(err));
        }
      },
    });
  };

  return (
    <Layout>
      <div className="group-workspace">
        {!selectedId ? <>
          <PageHeader title="Your groups" actions={<>
            {!user?.isDemo && <Button onClick={() => setForm(form === "join" ? null : "join")} aria-expanded={form === "join"}>Join a group</Button>}
            <Button variant="primary" onClick={() => setForm(form === "create" ? null : "create")} aria-expanded={form === "create"}><Plus size={16} /> New group</Button>
          </>} />
          {form === "create" && <form className="group-inline-form" onSubmit={(event) => { event.preventDefault(); void handleCreate(); }}>
            <label className="field">Group name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Weekend trip" maxLength={80} autoFocus required /></label>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? "Creating…" : "Create group"}</Button>
          </form>}
          {form === "join" && <form className="group-inline-form" onSubmit={handleJoinGroup} noValidate>
            <label className="field">Group invite code<input value={joinCode} onChange={(event) => { setJoinCode(event.target.value); setJoinError(null); }} aria-invalid={!!joinError}
              aria-describedby={joinError ? "group-invite-error" : undefined} autoComplete="off" spellCheck={false} disabled={joining} autoFocus /></label>
            <Button type="submit" disabled={joining}>{joining ? "Joining…" : "Join group"}</Button>
            {joinError && <p id="group-invite-error" className="field-error" role="alert">{joinError}</p>}
          </form>}
          <div className="group-directory-tools">
            <label className="search-box"><span className="sr-only">Search groups</span><input placeholder="Search groups…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <select aria-label="Sort groups" value={sort} onChange={(event) => {
              setPage(0);
              setSort(event.target.value as GroupSort);
            }}>
              <option value="RECENT_ACTIVITY">Recent activity</option>
              <option value="NAME">Name A–Z</option>
              <option value="NEWEST">Newest groups</option>
            </select>
          </div>
          {loading && !groups.length && <div className="route-loading" role="status" aria-label="Loading groups"><Skeleton /><Skeleton /></div>}
          {error && <div className="error-box" role="alert"><p>Groups couldn’t load.</p><Button onClick={() => refetch()}>Try again</Button></div>}
          {!loading && !error && !groups.length && <EmptyState icon={Users} title={querySearch ? "No matching groups" : "No groups yet"}
            description={querySearch ? "Try another name." : "Create one to keep shared bills together."}
            action={querySearch ? <Button onClick={() => setSearch("")}>Clear search</Button> : undefined} />}
          {groups.length > 0 && <ul className="group-directory" aria-busy={loading}>
            {groups.slice(0, GROUPS_PAGE_SIZE).map((entry) => <li key={entry.id}>
              <Link className="group-directory-row" to={`?group=${encodeURIComponent(entry.id)}`}>
                <span className="group-avatar" aria-hidden="true">{entry.name.charAt(0).toUpperCase()}</span>
                <span><strong>{entry.name}</strong><small>{groupMeta(entry)}</small></span>
                <time dateTime={entry.lastActivityAt} className="group-activity">Updated {activityDate.format(new Date(entry.lastActivityAt))}</time>
                <CaretRightIcon size={16} aria-hidden="true" />
              </Link>
            </li>)}
          </ul>}
          {(page > 0 || groups.length > GROUPS_PAGE_SIZE) && <nav className="list-pagination" aria-label="Groups pages">
            <Button disabled={loading || !page} onClick={() => { setPage(page - 1); window.scrollTo(0, 0); }}>Previous</Button>
            <span aria-live="polite">Page {page + 1}</span>
            <Button disabled={loading || groups.length <= GROUPS_PAGE_SIZE} onClick={() => { setPage(page + 1); window.scrollTo(0, 0); }}>Next</Button>
          </nav>}
        </> : <>
          <Link className="group-back" to="/groups">All groups</Link>
          {detail.loading && !group && <div className="route-loading" role="status" aria-label="Loading group"><Skeleton /><Skeleton /></div>}
          {detail.error && <div className="error-box" role="alert"><p>Couldn’t open this group.</p><Button onClick={() => detail.refetch()}>Try again</Button></div>}
          {!detail.loading && !detail.error && !group && <p>This group is no longer available.</p>}
          {group && <>
            <PageHeader title={group.name} description={groupMeta(group)} actions={<Button variant="primary" onClick={() =>
              navigate(`/dashboard?group=${encodeURIComponent(group.id)}`, { state: { openCreateBill: true, groupId: group.id } })
            }><Plus size={16} /> New bill</Button>} />
            <div className="group-detail-grid">
              <section aria-labelledby="group-bills-title">
                <header className="group-section-head"><h2 id="group-bills-title">Recent bills</h2>
                  {group.billCount > 0 && <Link to={`/dashboard?group=${encodeURIComponent(group.id)}`}>View all bills</Link>}
                </header>
                {group.bills.length ? <ul className="group-bill-list">{group.bills.map((bill) => <li key={bill.id}>
                  <Link to={`/bill/${bill.id}${bill.status === "DRAFT" ? "" : "/summary"}`} className="group-bill-row">
                    <span className="group-bill-title">{bill.title}</span>
                    <BillStatus status={bill.status} />
                    <span className="amount">{formatCurrency(bill.totalCents, bill.currency)}</span>
                  </Link>
                </li>)}</ul> : <p className="hint">Bills for this group will appear here.</p>}
              </section>
              <section aria-labelledby="group-members-title">
                <header className="group-section-head"><h2 id="group-members-title">Members</h2></header>
                <ul>{members.slice(memberPage * MEMBERS_PAGE_SIZE, (memberPage + 1) * MEMBERS_PAGE_SIZE).map((member) => {
                  const label = member.displayName ?? member.user.name ?? "Unknown";
                  const isOwner = member.role === "OWNER" || member.user.id === group.ownerId;
                  return <li className="participant-row" key={member.id}>
                    <span className="participant-avatar" aria-hidden="true">{label.charAt(0).toUpperCase()}</span>
                    <span className="participant-info participant-name">{label}</span>
                    {isOwner && <Badge>Owner</Badge>}
                    {!isOwner && group.ownerId === meId && <Button variant="secondary" size="icon" className="danger" onClick={() => handleRemove(group.id, member.id)} aria-label={`Remove ${label} from group`}>
                      <UserMinus size={15} aria-hidden="true" />
                    </Button>}
                  </li>;
                })}</ul>
                {members.length > MEMBERS_PAGE_SIZE && <nav className="list-pagination" aria-label="Members pages">
                  <Button size="sm" disabled={!memberPage} onClick={() => setMemberPage(memberPage - 1)}>Previous</Button>
                  <span>Page {memberPage + 1}</span>
                  <Button size="sm" disabled={(memberPage + 1) * MEMBERS_PAGE_SIZE >= members.length} onClick={() => setMemberPage(memberPage + 1)}>Next</Button>
                </nav>}
                {canManage && <form className="group-inline-form" onSubmit={(event) => { event.preventDefault(); void handleInvite(); }}>
                  <label className="field">Guest name<input value={inviteName} onChange={(event) => setInviteName(event.target.value)} maxLength={80} required /></label>
                  <Button type="submit" disabled={inviting}>{inviting ? "Adding…" : "Add guest"}</Button>
                </form>}
                {!user?.isDemo && canManage && <div className="stack group-invite">
                  <Button onClick={() => handleCreateInvite(group.id)} disabled={creatingInvite}>{issuedInvite?.groupId === group.id ? "Replace invite code" : "Create invite code"}</Button>
                  {issuedInvite?.groupId === group.id && <label className="field">
                    <span>Share this code within seven days</span>
                    <input readOnly value={issuedInvite.code} onFocus={(event) => event.currentTarget.select()} aria-label={`Invite code for ${group.name}`} />
                  </label>}
                </div>}
              </section>
            </div>
          </>}
        </>}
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
