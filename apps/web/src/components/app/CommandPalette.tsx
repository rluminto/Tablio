import { Command } from "cmdk";
import {
  Copy,
  FolderOpen,
  LayoutDashboard,
  LogIn,
  LucideIcon,
  Plus,
  Receipt,
  Search,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { useToast } from "../ui/Toast";

interface CommandAction {
  id: string;
  label: string;
  detail: string;
  icon: LucideIcon;
  keywords: string[];
  run: () => void;
}

const OPEN_COMMAND_EVENT = "tablio:open-command";
const NEW_BILL_EVENT = "tablio:new-bill";

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_COMMAND_EVENT));
}

export function requestNewBill() {
  window.dispatchEvent(new Event(NEW_BILL_EVENT));
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };

    const onOpen = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_COMMAND_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_COMMAND_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
    };

    window.addEventListener("keydown", onEscape, true);
    return () => window.removeEventListener("keydown", onEscape, true);
  }, [open]);

  const go = useCallback((path: string) => {
    setOpen(false);
    navigate(path);
  }, [navigate]);

  const actions = useMemo<CommandAction[]>(() => {
    const createNewBill = () => {
      setOpen(false);
      if (!isAuthenticated) {
        navigate("/auth");
        return;
      }
      if (location.pathname === "/dashboard") {
        requestNewBill();
        return;
      }
      navigate("/dashboard", { state: { openCreateBill: true } });
    };

    return [
      {
        id: "new-bill",
        label: "Create new bill",
        detail: "Start a fresh split",
        icon: Plus,
        keywords: ["create", "new", "bill", "split"],
        run: createNewBill,
      },
      {
        id: "dashboard",
        label: "Go to dashboard",
        detail: "Review drafts and active bills",
        icon: LayoutDashboard,
        keywords: ["home", "bills", "overview"],
        run: () => go(isAuthenticated ? "/dashboard" : "/"),
      },
      {
        id: "friends",
        label: "Open friends",
        detail: "Manage friend requests",
        icon: Users,
        keywords: ["people", "social", "requests"],
        run: () => go(isAuthenticated ? "/friends" : "/auth"),
      },
      {
        id: "groups",
        label: "Open groups",
        detail: "Manage recurring split groups",
        icon: FolderOpen,
        keywords: ["crew", "team", "group"],
        run: () => go(isAuthenticated ? "/groups" : "/auth"),
      },
      {
        id: "copy-link",
        label: "Copy current link",
        detail: "Share this page",
        icon: Copy,
        keywords: ["share", "url", "clipboard"],
        run: async () => {
          setOpen(false);
          try {
            await navigator.clipboard.writeText(window.location.href);
            addToast("success", "Link copied");
          } catch {
            addToast("error", "Could not copy link");
          }
        },
      },
      {
        id: "sign-in",
        label: isAuthenticated ? "Account" : "Sign in",
        detail: isAuthenticated ? "View account session" : "Access your bills",
        icon: isAuthenticated ? Receipt : LogIn,
        keywords: ["auth", "account", "login"],
        run: () => go("/auth"),
      },
    ];
  }, [addToast, go, isAuthenticated, location.pathname, navigate]);

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command menu"
      className="command-dialog"
    >
      <div className="command-input-row">
        <Search size={18} aria-hidden="true" />
        <Command.Input placeholder="Search actions, pages, and shortcuts..." />
      </div>
      <Command.List className="command-list">
        <Command.Empty className="command-empty">No matching actions.</Command.Empty>
        <Command.Group heading="Actions">
          {actions.map((action) => (
            <Command.Item
              key={action.id}
              value={action.label}
              keywords={action.keywords}
              onSelect={action.run}
              className="command-item"
            >
              <span className="command-item-icon">
                <action.icon size={16} aria-hidden="true" />
              </span>
              <span>
                <strong>{action.label}</strong>
                <small>{action.detail}</small>
              </span>
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Separator className="command-separator" />
        <div className="command-footer">
          <span>Enter to run</span>
          <span>Esc to close</span>
        </div>
      </Command.List>
    </Command.Dialog>
  );
}
