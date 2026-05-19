import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: object) => void;
          renderButton: (element: HTMLElement, config: object) => void;
        };
      };
    };
  }
}

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

export default function GoogleButton() {
  const { login } = useAuth();
  const { toast } = useToast();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID) return;

    const tryInit = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: handleCredential,
      });
      if (buttonRef.current) {
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: "filled_black",
          size: "large",
          width: buttonRef.current.offsetWidth || 320,
          text: "continue_with",
          shape: "rectangular",
        });
      }
      setReady(true);
    };

    if (window.google?.accounts?.id) {
      tryInit();
    } else {
      const interval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(interval);
          tryInit();
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, []);

  const handleCredential = async (response: { credential: string }) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Google sign-in failed", description: data.error ?? "Unknown error", variant: "destructive" });
        return;
      }
      login(data.token, data.user);
    } catch {
      toast({ title: "Google sign-in failed", description: "Could not connect to server", variant: "destructive" });
    }
  };

  if (!CLIENT_ID) return null;

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="flex items-center gap-2 w-full">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>
      <div
        ref={buttonRef}
        className="w-full flex justify-center"
        style={{ minHeight: 40, opacity: ready ? 1 : 0, transition: "opacity 0.2s" }}
      />
    </div>
  );
}
