import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { Moon, Sun, ShieldBan, Users, Zap } from "lucide-react";
import { Link } from "wouter";
import { FeedbackButton } from "@/components/FeedbackModal";
import { useAuth } from "@/contexts/AuthContext";

export default function SettingsPage() {
  const { user } = useAuth();
  const [isDark, setIsDark] = useState(() => {
    const stored = localStorage.getItem("theme");
    if (stored) return stored === "dark";
    return true;
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  return (
    <AppLayout title="Settings">
      <div className="h-full overflow-y-auto">
        <div className="max-w-lg mx-auto px-4 py-6 space-y-4">

          {/* Appearance */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Appearance</h3>
            </div>
            <div
              data-testid="toggle-dark-mode"
              className="flex items-center justify-between px-4 py-4 hover:bg-accent transition-colors cursor-pointer active:bg-accent/80"
              onClick={() => setIsDark(!isDark)}
            >
              <div className="flex items-center gap-3">
                {isDark ? (
                  <Moon className="w-5 h-5 text-primary" />
                ) : (
                  <Sun className="w-5 h-5 text-amber-500" />
                )}
                <div>
                  <p className="text-sm font-medium text-foreground">Dark mode</p>
                  <p className="text-xs text-muted-foreground">{isDark ? "Currently dark" : "Currently light"}</p>
                </div>
              </div>
              <div className={`w-11 h-6 rounded-full transition-all duration-200 ${isDark ? "bg-primary" : "bg-muted"} relative flex-shrink-0 shadow-inner`}>
                <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${isDark ? "translate-x-5" : "translate-x-0"}`} />
              </div>
            </div>
          </div>

          {/* Privacy */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Privacy</h3>
            </div>
            <Link href="/blocked">
              <div data-testid="link-blocked-settings" className="flex items-center gap-3 px-4 py-4 hover:bg-accent transition-colors cursor-pointer active:bg-accent/80">
                <ShieldBan className="w-5 h-5 text-muted-foreground" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">Blocked users</p>
                  <p className="text-xs text-muted-foreground">Manage who you've blocked</p>
                </div>
                <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </Link>
            <Link href="/requests">
              <div className="flex items-center gap-3 px-4 py-4 hover:bg-accent transition-colors cursor-pointer border-t border-border active:bg-accent/80">
                <Users className="w-5 h-5 text-muted-foreground" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">Friend requests</p>
                  <p className="text-xs text-muted-foreground">Manage pending requests</p>
                </div>
                <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </Link>
          </div>

          {/* Feedback */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Support</h3>
            </div>
            <FeedbackButton
              variant="button"
              prefillName={user?.displayName ?? ""}
              prefillEmail={user?.email ?? ""}
            />
          </div>

          {/* About */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">About</h3>
            </div>
            <div className="flex items-center gap-3 px-4 py-4">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center flex-shrink-0">
                <Zap className="w-4 h-4 text-white" fill="white" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">ElhamChat</p>
                <p className="text-xs text-muted-foreground">Secure, private messaging for real connections</p>
              </div>
            </div>
          </div>

        </div>
      </div>
    </AppLayout>
  );
}
