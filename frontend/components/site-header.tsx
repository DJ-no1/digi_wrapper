import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const nav = [
  { href: "/", label: "Home" },
  { href: "/droplets", label: "Terminal" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/80 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-foreground"
          >
            Digi Wrapper
          </Link>
          <Separator orientation="vertical" className="h-4" />
          <Badge variant="secondary" className="hidden text-xs font-normal sm:inline-flex">
            1h droplet
          </Badge>
        </div>
        <nav className="flex shrink-0 items-center gap-1" aria-label="Main">
          {nav.map((item) => (
            <ButtonLink key={item.href} href={item.href} label={item.label} />
          ))}
        </nav>
      </div>
    </header>
  );
}

function ButtonLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {label}
    </Link>
  );
}
