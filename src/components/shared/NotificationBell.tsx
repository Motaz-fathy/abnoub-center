"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/modules/work/actions/work-actions";

interface NotifItem {
  id: string;
  entityType: string;
  entityId: string | null;
  title: string;
  text: string;
  readAt: string | null;
}

export function NotificationBell() {
  const [items, setItems] = useState<NotifItem[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ items?: NotifItem[] }>) : null))
      .then((data) => {
        if (active && data?.items) {
          setItems(data.items);
        }
      })
      .catch(() => {
        // ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, []);

  const unread = items.filter((i) => !i.readAt).length;

  async function handleRead(id: string) {
    await markNotificationReadAction({ notificationId: id });
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, readAt: new Date().toISOString() } : i)),
    );
  }

  async function handleReadAll() {
    await markAllNotificationsReadAction({});
    setItems((prev) => prev.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() })));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="الإشعارات"
            className="relative"
          />
        }
      >
        <Bell className="size-4" />
        {unread > 0 && (
          <span className="bg-destructive text-destructive-foreground absolute -top-0.5 -end-0.5 flex size-4 items-center justify-center rounded-full text-[10px] font-bold">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1.5 text-xs font-semibold">
          <span>الإشعارات ({unread} غير مقروء)</span>
          {unread > 0 && (
            <button
              type="button"
              onClick={handleReadAll}
              className="text-primary flex items-center gap-1 hover:underline"
            >
              <CheckCheck className="size-3.5" />
              تحديد الكل كمقروء
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <div className="text-muted-foreground p-4 text-center text-xs">لا توجد إشعارات</div>
        ) : (
          items.map((n) => {
            const href =
              n.entityType === "TASK" && n.entityId ? `/work/tasks/${n.entityId}` : "/work";
            return (
              <DropdownMenuItem
                key={n.id}
                onClick={() => handleRead(n.id)}
                render={<Link href={href} />}
                className={`flex flex-col items-start gap-0.5 py-2 ${!n.readAt ? "bg-primary/5 font-semibold" : ""}`}
              >
                <span className="text-xs">{n.title}</span>
                <span className="text-muted-foreground line-clamp-2 text-[11px]">{n.text}</span>
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
