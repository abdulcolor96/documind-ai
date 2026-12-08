import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { DEMO_BANNER_TEXT } from "@/lib/auth/demo-constants";

export function DemoBanner() {
  return (
    <div className="border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-sm text-amber-950 dark:text-amber-100 md:px-6">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-background/60"
        >
          Demo workspace
        </Badge>
        <p className="min-w-0 flex-1 leading-relaxed">
          {DEMO_BANNER_TEXT}{" "}
          <Link
            href="/sign-up"
            className="font-medium underline-offset-4 hover:underline"
          >
            Create your own account
          </Link>{" "}
          for a private workspace.
        </p>
      </div>
    </div>
  );
}
