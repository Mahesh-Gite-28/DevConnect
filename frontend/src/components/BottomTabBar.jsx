import { Link, useLocation } from "react-router-dom";
import { Layers, Sparkles, ClipboardList, MessagesSquare, User } from "lucide-react";

const tabs = [
  ["/feed", "Feed", <Layers size={19} strokeWidth={1.75} />],
  ["/smart-matches", "Matches", <Sparkles size={19} strokeWidth={1.75} />],
  ["/board", "Board", <ClipboardList size={19} strokeWidth={1.75} />],
  ["/connections", "Chats", <MessagesSquare size={19} strokeWidth={1.75} />],
  ["/profile", "Profile", <User size={19} strokeWidth={1.75} />],
];

export default function BottomTabBar() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-[#0A0A0B]/70 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="grid h-16 grid-cols-5">
        {tabs.map(([href, label, icon]) => {
          const active = pathname === href || (href !== "/feed" && pathname.startsWith(href + "/"));
          return (
            <Link key={href} to={href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-accent" : "text-muted"}`}>
              {icon}{label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
