import {
  Dock,
  DollarSign,
  Home,
  Laptop,
  PanelLeft,
  ChevronRight,
} from "lucide-react";
import { Link, useLocation } from "@tanstack/react-router";

export function NavLinks() {
  const pathname = useLocation({ select: (l) => l.pathname });

  const links = [
    {
      to: "/" as const,
      label: "Home",
      icon: <Home className="h-5 w-5 inline-block mr-2" />,
    },
    {
      to: "/pricing" as const,
      label: "Pricing",
      icon: <DollarSign className="h-5 w-5 inline-block mr-1" />,
    },
    {
      to: "/dashboard" as const,
      label: "Dashboard",
      icon: <PanelLeft className="h-5 w-5 inline-block mr-2" />,
    },
    {
      to: "/download" as const,
      label: "Get App Free",
      icon: <Laptop className="h-5 w-5 inline-block mr-2" />,
    },
    {
      to: "/about" as const,
      label: "About Us",
      icon: <Dock className="h-5 w-5 inline-block mr-2" />,
    },
  ];

  return (
    <>
      {links.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          className={`inline-flex items-center px-3 py-1.5 text-sm transition-colors rounded-md hover:bg-muted/50 ${
            pathname === link.to
              ? "text-foreground font-medium"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {link.label}
        </Link>
      ))}
    </>
  );
}

interface MobileNavLinksProps {
  onLinkClick: () => void;
}

export function MobileNavLinks({ onLinkClick }: MobileNavLinksProps) {
  const pathname = useLocation({ select: (l) => l.pathname });

  const links = [
    {
      to: "/" as const,
      label: "Home",
      icon: <Home className="h-5 w-5" />,
      description: "Back to homepage",
    },
    {
      to: "/pricing" as const,
      label: "Pricing",
      icon: <DollarSign className="h-5 w-5" />,
      description: "View our plans",
    },
    {
      to: "/dashboard" as const,
      label: "Dashboard",
      icon: <PanelLeft className="h-5 w-5" />,
      description: "Manage your account",
    },
    {
      to: "/download" as const,
      label: "Get App Free",
      icon: <Laptop className="h-5 w-5" />,
      description: "Download desktop app",
    },
    {
      to: "/about" as const,
      label: "About Us",
      icon: <Dock className="h-5 w-5" />,
      description: "Learn about GenMeta",
    },
  ];

  return (
    <>
      {links.map((link, index) => {
        const isActive = pathname === link.to;
        return (
          <div
            key={link.to}
            className="transform transition-all duration-200 ease-in-out"
            style={{
              animationDelay: `${index * 50}ms`,
              animation: "slideInFromRight 0.3s ease-out forwards",
            }}
          >
            <Link
              to={link.to}
              onClick={onLinkClick}
              className={`group flex items-center justify-between w-full p-3 rounded-lg transition-all duration-200 hover:scale-[0.98] ${
                isActive
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : "hover:bg-muted/80 text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-md transition-colors duration-200 ${
                    isActive
                      ? "bg-primary/20 text-primary"
                      : "bg-muted group-hover:bg-muted-foreground/20"
                  }`}
                >
                  {link.icon}
                </div>
                <div className="flex flex-col items-start">
                  <span className="font-medium text-sm">{link.label}</span>
                  <span className="text-xs opacity-70">{link.description}</span>
                </div>
              </div>
              <ChevronRight
                className={`h-4 w-4 transition-all duration-200 ${
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground group-hover:text-foreground group-hover:translate-x-1"
                }`}
              />
            </Link>
          </div>
        );
      })}
    </>
  );
}
