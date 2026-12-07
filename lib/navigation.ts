import {
  FileTextIcon,
  FolderIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  type LucideIcon,
} from "lucide-react";

export type AppNavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
};

export const appNavItems: AppNavItem[] = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboardIcon,
    description: "Live counts and recent activity",
  },
  {
    title: "Documents",
    href: "/documents",
    icon: FileTextIcon,
    description: "Upload, search, and process files",
  },
  {
    title: "Collections",
    href: "/collections",
    icon: FolderIcon,
    description: "Group documents for scoped work",
  },
  {
    title: "Chat",
    href: "/chat",
    icon: MessageSquareIcon,
    description: "Grounded answers with citations",
  },
];
