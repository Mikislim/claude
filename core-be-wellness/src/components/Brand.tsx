import Link from "next/link";

export function Brand({ href = "/", sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="brand">
      <b>CB</b>
      <span>
        CORE BE WELLNESS
        {sub && <small>{sub}</small>}
      </span>
    </Link>
  );
}
