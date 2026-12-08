"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const pages = [
  ["/product/", "产品"],
  ["/self-host/", "自托管"],
  ["/clients/", "客户端"],
  ["/download/", "下载"],
];

export default function Navigation() {
  const path = usePathname().replace(/\/$/, "");
  return (
    <nav aria-label="主导航">
      {pages.map(([href, label]) => (
        <Link href={href} key={href} aria-current={path === href.slice(0, -1) ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
