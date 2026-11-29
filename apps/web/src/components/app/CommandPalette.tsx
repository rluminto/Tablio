import { Command } from "cmdk";
import * as Dialog from "@radix-ui/react-dialog";
import { CopyIcon as Copy } from "@phosphor-icons/react/dist/csr/Copy";
import { FolderOpenIcon as FolderOpen } from "@phosphor-icons/react/dist/csr/FolderOpen";
import { SquaresFourIcon as LayoutDashboard } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { SignInIcon as LogIn } from "@phosphor-icons/react/dist/csr/SignIn";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { ReceiptIcon as Receipt } from "@phosphor-icons/react/dist/csr/Receipt";
import { MagnifyingGlassIcon as Search } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/csr/Users";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { useToast } from "../ui/Toast";

interface CommandAction {
  id: string;
  label: string;
  detail: string;
  icon: PhosphorIcon;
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
  const previousFocus = useRef<HTMLElement | null>(null);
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
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="create-bill-overlay" />
        <Dialog.Content
          className="command-dialog"
          onOpenAutoFocus={() => {
            previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            previousFocus.current?.focus();
          }}
        >
          <Dialog.Title className="sr-only">Command menu</Dialog.Title>
          <Dialog.Description className="sr-only">Find actions and jump to pages.</Dialog.Description>
          <Command label="Search commands">
            <div className="command-input-row">
              <Search size={18} aria-hidden="true" />
              <Command.Input placeholder="Search actions, pages, and shortcuts..." />
            </div>
            <Command.List className="command-list">
              <Command.Empty className="command-empty">No matching actions.</Command.Empty>
              <Command.Group aria-label="Actions">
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
            </Command.List>
            <div className="command-footer" aria-hidden="true">
              <span>Enter to select</span>
              <span>Esc to close</span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
