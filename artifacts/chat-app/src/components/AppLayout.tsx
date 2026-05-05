import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Home, Search, Users, User, Settings, Shield, MessageSquare } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { UserAvatar } from "./UserAvatar";
import { useListIncomingRequests } from "@workspace/api-client-react";

interface AppLayoutProps {
  children: ReactNode;
  title?: string;
  showBack?: boolean;
  backHref?: string;
  headerRight?: ReactNode;
}

const navItems = [
  { href: "/", icon: Home, label: "Chats" },
  { href: "/search", icon: Search, label: "Search" },
  { href: "/requests", icon: Users, label: "Requests" },
  { href: "/profile", icon: User, label: "Profile" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

export function AppLayout({ children, title, showBack, backHref, headerRight }: AppLayoutProps) {
  const { user } = useAuth();
  const [location] = useLocation();
  const { data: incoming } = useListIncomingRequests();
  const pendingCount = incoming?.length ?? 0;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className="hidden sm:flex flex-col w-16 lg:w-56 border-r border-border bg-sidebar flex-shrink-0">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-3 lg:px-4 py-4 border-b border-border">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
            <MessageSquare className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="hidden lg:block font-bold text-foreground text-base tracking-tight">ChatSphere</span>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 space-y-0.5 px-1.5 lg:px-2">
          {navItems.map(({ href, icon: Icon, label }) => {
            const isActive = href === "/" ? location === "/" : location.startsWith(href);
            return (
              <Link key={href} href={href}>
                <div
                  data-testid={`nav-${label.toLowerCase()}`}
                  className={`relative flex items-center gap-3 px-2.5 lg:px-3 py-2.5 rounded-lg transition-colors cursor-pointer group ${
                    isActive
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <div className="relative flex-shrink-0">
                    <Icon className="w-4.5 h-4.5" strokeWidth={isActive ? 2.5 : 2} />
                    {label === "Requests" && pendingCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 bg-primary text-primary-foreground text-xs font-bold rounded-full flex items-center justify-center px-0.5">
                        {pendingCount > 9 ? "9+" : pendingCount}
                      </span>
                    )}
                  </div>
                  <span className="hidden lg:block text-sm font-medium">{label}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        {/* User at bottom */}
        {user && (
          <div className="px-1.5 lg:px-2 pb-3">
            <Link href="/profile">
              <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-accent cursor-pointer transition-colors">
                <UserAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} isOnline={true} size="sm" />
                <div className="hidden lg:block overflow-hidden">
                  <p className="text-xs font-medium text-foreground truncate">{user.displayName}</p>
                  <p className="text-xs text-muted-foreground truncate">@{user.username}</p>
                </div>
              </div>
            </Link>
          </div>
        )}
      </aside>

      {/* Main */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Header */}
        {title !== undefined && (
          <header className="flex items-center justify-between px-4 h-14 border-b border-border bg-sidebar/50 flex-shrink-0">
            <div className="flex items-center gap-3">
              {showBack && backHref && (
                <Link href={backHref}>
                  <button className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                </Link>
              )}
              <h1 className="font-semibold text-foreground text-base">{title}</h1>
            </div>
            {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
          </header>
        )}

        {/* Content */}
        <main className="flex-1 overflow-hidden">
          {children}
        </main>

        {/* Bottom nav (mobile) */}
        <nav className="sm:hidden flex border-t border-border bg-sidebar flex-shrink-0">
          {navItems.map(({ href, icon: Icon, label }) => {
            const isActive = href === "/" ? location === "/" : location.startsWith(href);
            return (
              <Link key={href} href={href} className="flex-1">
                <div
                  data-testid={`mobile-nav-${label.toLowerCase()}`}
                  className={`relative flex flex-col items-center gap-1 py-2.5 transition-colors ${
                    isActive ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
                    {label === "Requests" && pendingCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-primary text-primary-foreground text-[8px] font-bold rounded-full flex items-center justify-center">
                        {pendingCount > 9 ? "9" : pendingCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium">{label}</span>
                </div>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
