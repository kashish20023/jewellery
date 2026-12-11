"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useWishlist } from "@/components/wishlist/WishlistContext";
import { useCart } from "@/components/cart/CartContext";
import { ImageWithFallback } from "@/components/common/ImageWithFallback";
import type { NavCollection } from "@/lib/navigation";
import type { CategoryDefinition } from "@/lib/categories";
import { Menu, X, Heart, ShoppingBag, Search, ChevronDown, ChevronRight } from "lucide-react";
import { PANEL, QUICK } from "@/components/motion/tokens";
import { CountBadge } from "@/components/motion/CountBadge";
import { ScrollProgress } from "@/components/motion/ScrollProgress";

const WORDMARK_BLACK =
  "https://res.cloudinary.com/b3ddq6fp/image/upload/v1795255327/chudiwalas/site/brand/wordmark-black.png";

/**
 * Promotional links that sit beside the two data-driven menus. Kept short on
 * purpose: Indian fine-jewellery storefronts put one or two merchandising
 * entry points next to the category and collection menus, not a dozen.
 */
const PROMO_LINKS = [
  { label: "New in", href: "/shop?sort=newest" },
  { label: "Ready to ship", href: "/shop?availability=ready" },
  { label: "Book an appointment", href: "/consultation" },
];

const MORE_LINKS = [
  { label: "Our story", href: "/about" },
  { label: "Book a consultation", href: "/consultation" },
  { label: "FAQs", href: "/faqs" },
];

/** One shared type scale for every link in the centred nav row. */
const NAV_LINK = "text-[15px] font-semibold tracking-[0.01em] transition-colors";

/**
 * The mega-menu tiles land one after another rather than as a single block.
 * Seven photographs appearing at once reads as a page load; a 40ms cascade
 * reads as a drawer being opened, and it draws the eye left to right along the
 * row the visitor is about to choose from.
 */
const TILE_GROUP = { hidden: {}, shown: { transition: { staggerChildren: 0.04, delayChildren: 0.04 } } };
const TILE_ITEM = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: QUICK },
};

/** The drawer and its backdrop travel together under one set of labels. */
const DRAWER_BACKDROP = { hidden: { opacity: 0 }, shown: { opacity: 1 } };
const DRAWER_PANEL = { hidden: { x: "-100%" }, shown: { x: 0 } };

/** A drawer accordion opening to its natural height. */
const ACCORDION = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
} as const;

/**
 * The merchandising links carry a query string, so deciding whether one is the
 * current page means reading the query. `useSearchParams()` is the only reader
 * that agrees between the server and the client: `window.location` does not
 * exist during SSR, so branching on it made the first client render disagree
 * with the server HTML and React refused to patch the class up. Next requires a
 * Suspense boundary around the hook, which also keeps statically rendered pages
 * static — they fall back to this component with no query, which is the correct
 * unhighlighted state for a page that carries no filter.
 */
function PromoLinks({
  pathname,
  onHover,
  search,
}: {
  pathname: string;
  onHover: () => void;
  search: URLSearchParams | null;
}) {
  return (
    <>
      {PROMO_LINKS.map((l) => {
        const [path, query] = l.href.split("?");
        const [key, value] = query ? query.split("=") : [];
        const active = pathname === path && (!key || search?.get(key) === value);
        return (
          <Link
            key={l.href}
            href={l.href}
            onMouseEnter={onHover}
            className={`${NAV_LINK} ${active ? "text-olive-700" : "text-charcoal-900 hover:text-olive-700"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </>
  );
}

function PromoLinksWithQuery(props: { pathname: string; onHover: () => void }) {
  return <PromoLinks {...props} search={useSearchParams()} />;
}

type MenuKey = "category" | "collections";

export interface HeaderProps {
  categories: CategoryDefinition[];
  collections: NavCollection[];
}

export function Header({ categories, collections }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<MenuKey | null>(null);
  const [drawerSection, setDrawerSection] = useState<MenuKey | null>("category");
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const { count: wishlistCount } = useWishlist();
  const { itemCount: cartCount, openCart } = useCart();

  /**
   * The bar tightens once the page has moved. Fine-jewellery storefronts give
   * the wordmark room at the top of the page and then get out of the way of
   * the photography, and a shorter sticky bar is what makes that possible
   * without hiding the menu on scroll.
   */
  const [condensed, setCondensed] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", (v) => setCondensed(v > 48));
  // A reload partway down a page starts already scrolled and fires no change
  // event, so the first state has to be read directly. After hydration, so the
  // server and the client agree on the opening markup.
  useEffect(() => {
    setCondensed(window.scrollY > 48);
  }, []);

  const navRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOpen(false);
    setMenu(null);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      setMenu(null);
      setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  /** The search field is revealed on demand, so it has to take focus itself. */
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  /** Hover intent: a short grace period so the pointer can cross the gap. */
  const hoverOpen = useCallback((key: MenuKey) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setSearchOpen(false);
    setMenu(key);
  }, []);

  const hoverClose = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setMenu(null), 140);
  }, []);

  /** Tabbing out of the nav region closes whatever panel was open. */
  const onNavBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!navRef.current) return;
    if (e.relatedTarget instanceof Node && navRef.current.contains(e.relatedTarget)) return;
    setMenu(null);
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/shop?q=${encodeURIComponent(term)}` : "/shop");
    setOpen(false);
    setSearchOpen(false);
  };

  /** Plain path links only; query-string links are handled by `PromoLinks`. */
  const isActive = (href: string) => pathname === href;

  /** Desktop trigger for one of the two mega menus. */
  const menuTrigger = (key: MenuKey, label: string) => {
    const expanded = menu === key;
    return (
      <button
        type="button"
        aria-expanded={expanded}
        aria-haspopup="true"
        aria-controls={`nav-panel-${key}`}
        onClick={() => {
          setSearchOpen(false);
          setMenu(expanded ? null : key);
        }}
        onMouseEnter={() => hoverOpen(key)}
        onFocus={() => hoverOpen(key)}
        className={`inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-olive-600 ${NAV_LINK} ${
          expanded ? "text-olive-700" : "text-charcoal-900 hover:text-olive-700"
        }`}
      >
        {label}
        <ChevronDown className={`w-3.5 h-3.5 stroke-[2] transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
    );
  };

  /** A mega-menu tile: photograph over label, as on the homepage grid. */
  const tile = (href: string, title: string, image: string | null, caption?: string) => (
    <Link key={href} href={href} onClick={() => setMenu(null)} className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-olive-600">
      {/* Decorative: the caption below is the link's accessible name */}
      <div className="relative aspect-[4/5] w-full overflow-hidden tile-product" aria-hidden="true">
        <ImageWithFallback
          src={image || ""}
          alt=""
          fallbackTitle={title}
          fill
          sizes="180px"
          className="object-cover object-center img-zoom"
        />
      </div>
      <p className="mt-2 text-[13px] font-medium text-charcoal-900 group-hover:text-olive-700 transition-colors">{title}</p>
      {caption && <p className="mt-0.5 text-[11px] text-charcoal-500 line-clamp-2">{caption}</p>}
    </Link>
  );

  const categoryPanel = (
    <div id="nav-panel-category" className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] uppercase tracking-[0.18em] text-charcoal-500 font-medium">Shop by category</p>
        <Link href="/shop" onClick={() => setMenu(null)} className="text-[12px] font-medium text-olive-700 hover:underline">
          All jewellery →
        </Link>
      </div>
      <motion.div
        className="mt-4 grid grid-cols-4 xl:grid-cols-7 gap-4"
        initial="hidden"
        animate="shown"
        variants={TILE_GROUP}
      >
        {categories.map((c) => (
          <motion.div key={c.slug} variants={TILE_ITEM}>
            {tile(`/shop?category=${c.slug}`, c.label, c.bannerImageUrl)}
          </motion.div>
        ))}
      </motion.div>
    </div>
  );

  const collectionsPanel = (
    <div id="nav-panel-collections" className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] uppercase tracking-[0.18em] text-charcoal-500 font-medium">Shop by collection</p>
        <Link href="/collections" onClick={() => setMenu(null)} className="text-[12px] font-medium text-olive-700 hover:underline">
          All collections →
        </Link>
      </div>
      {collections.length === 0 ? (
        <p className="mt-4 text-sm text-charcoal-600">
          No collections are published yet.{" "}
          <Link href="/shop" onClick={() => setMenu(null)} className="text-olive-700 hover:underline">
            Browse all jewellery
          </Link>
          .
        </p>
      ) : (
        <motion.div
          className="mt-4 grid grid-cols-4 xl:grid-cols-5 gap-4"
          initial="hidden"
          animate="shown"
          variants={TILE_GROUP}
        >
          {collections.slice(0, 10).map((c) => (
            <motion.div key={c.slug} variants={TILE_ITEM}>
              {tile(`/collections/${c.slug}`, c.title, c.bannerImageUrl)}
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );

  const iconButton = "w-11 h-11 flex items-center justify-center text-charcoal-900 hover:text-olive-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-olive-600";
  const badge =
    "absolute top-1.5 right-1.5 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-medium flex items-center justify-center tabular-nums";

  return (
    <>
      <a href="#main-content" className="skip-to-content">
        Skip to primary content
      </a>

      {/* Thin announcement bar: the only olive block above the fold */}
      <div className="bg-olive-600 text-ivory-50 text-[10px] sm:text-[11px] tracking-[0.14em] uppercase py-2.5 px-4 text-center">
        <span className="sm:hidden">BIS hallmarked · Insured delivery</span>
        <span className="hidden sm:inline">BIS hallmarked · Certified stones · Insured delivery across India</span>
      </div>

      <header className="sticky top-0 z-40 bg-white border-b border-charcoal-100">
        {/*
          One bar, the way fine-jewellery houses lay it out: wordmark on the
          left, the whole menu centred in the space between, utilities on the
          right. The menu wraps onto a second line rather than scrolling, so
          adding a link never pushes the icons off the edge.
        */}
        <div ref={navRef} onBlur={onNavBlur} onMouseLeave={hoverClose}>
          <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8">
            <div
              className={`relative flex items-center justify-between gap-2 sm:gap-4 transition-[padding] duration-300 ease-out ${
                condensed ? "py-2 lg:py-3" : "py-3.5 lg:py-5"
              }`}
            >
              {/* Mobile: drawer + search sit left of the centred wordmark */}
              <div className="flex lg:hidden -ml-2">
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  aria-expanded={open}
                  aria-label="Open menu"
                  className={iconButton}
                >
                  <Menu className="w-6 h-6 stroke-[1.5]" />
                </button>
                <button
                  type="button"
                  onClick={() => { setMenu(null); setSearchOpen((v) => !v); }}
                  aria-expanded={searchOpen}
                  aria-label="Search"
                  className={iconButton}
                >
                  <Search className="w-5 h-5 stroke-[1.5]" />
                </button>
              </div>

              <div className="absolute left-1/2 -translate-x-1/2 lg:static lg:translate-x-0 lg:shrink-0">
                <Link href="/" aria-label="Chudiwalas, home" className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-olive-600">
                  <Image
                    src={WORDMARK_BLACK}
                    alt="Chudiwalas"
                    width={2097}
                    height={225}
                    priority
                    className={`w-auto transition-[height] duration-300 ease-out ${
                      condensed ? "h-[16px] sm:h-[20px] lg:h-[21px]" : "h-[18px] sm:h-[24px] lg:h-[26px]"
                    }`}
                  />
                </Link>
              </div>

              <nav
                aria-label="Primary"
                className="hidden lg:flex flex-1 flex-wrap items-center justify-center gap-x-5 gap-y-2"
              >
                <Link
                  href="/shop"
                  onMouseEnter={hoverClose}
                  className={`${NAV_LINK} ${isActive("/shop") ? "text-olive-700" : "text-charcoal-900 hover:text-olive-700"}`}
                >
                  All jewellery
                </Link>
                {menuTrigger("category", "Shop by category")}
                {menuTrigger("collections", "Shop by collection")}
                <Suspense fallback={<PromoLinks pathname={pathname} onHover={hoverClose} search={null} />}>
                  <PromoLinksWithQuery pathname={pathname} onHover={hoverClose} />
                </Suspense>
                <Link
                  href="/about"
                  onMouseEnter={hoverClose}
                  className={`${NAV_LINK} ${isActive("/about") ? "text-olive-700" : "text-charcoal-900 hover:text-olive-700"}`}
                >
                  Our story
                </Link>
              </nav>

              <div className="flex items-center justify-end shrink-0 -mr-2 lg:-mr-3">
                <button
                  type="button"
                  onClick={() => { setMenu(null); setSearchOpen((v) => !v); }}
                  aria-expanded={searchOpen}
                  aria-label="Search"
                  className={`hidden lg:flex ${iconButton}`}
                >
                  <Search className="w-5 h-5 stroke-[1.5]" />
                </button>
                <Link href="/wishlist" aria-label={`Wishlist, ${wishlistCount} items`} className={`relative ${iconButton}`}>
                  <Heart className="w-5 h-5 stroke-[1.5]" />
                  <CountBadge count={wishlistCount} className={badge} />
                </Link>
                <button type="button" onClick={openCart} aria-label={`Bag, ${cartCount} items`} className={`relative ${iconButton}`}>
                  <ShoppingBag className="w-5 h-5 stroke-[1.5]" />
                  <CountBadge count={cartCount} className={badge} />
                </button>
              </div>
            </div>
          </div>

          {/*
            Full-width dropdown panel, the house style on Indian jewellery
            storefronts. One panel serves both menus: moving from one trigger to
            the other swaps the contents instantly, where a keyed panel would
            make the pointer wait out an exit before the next menu arrived. The
            inner key re-runs the tile cascade on each swap, and the panel's own
            exit only plays when the menu really closes.
          */}
          <AnimatePresence>
            {menu && (
              <motion.div
                className="absolute left-0 right-0 bg-white border-t border-charcoal-100 border-b shadow-[0_18px_28px_-20px_rgba(20,20,20,0.35)]"
                onMouseEnter={() => hoverOpen(menu)}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={QUICK}
              >
                <div key={menu}>{menu === "category" ? categoryPanel : collectionsPanel}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Search is an icon, not a permanent field; it opens this strip */}
        <AnimatePresence initial={false}>
          {searchOpen && (
            <motion.div
              className="border-t border-charcoal-100 bg-white overflow-hidden"
              initial={ACCORDION.initial}
              animate={ACCORDION.animate}
              exit={ACCORDION.exit}
              transition={QUICK}
            >
            <form
              role="search"
              onSubmit={submitSearch}
              className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-3"
            >
              <Search className="w-4 h-4 text-charcoal-400 shrink-0" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search jewellery, e.g. polki choker"
                aria-label="Search jewellery"
                className="flex-1 bg-transparent text-sm focus:outline-none placeholder:text-charcoal-400 min-w-0"
              />
              <button type="submit" className="text-[12px] font-medium text-olive-700 hover:underline">
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="w-8 h-8 flex items-center justify-center text-charcoal-500 hover:text-charcoal-900"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
            </motion.div>
          )}
        </AnimatePresence>
        <ScrollProgress />
      </header>

      {/*
        Mobile drawer. The shell carries the variant labels so the backdrop and
        the sliding panel share one timeline, and AnimatePresence holds the
        whole dialog in the tree until the panel has travelled back out.
      */}
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-0 z-50 lg:hidden flex"
            initial="hidden"
            animate="shown"
            exit="hidden"
          >
            <motion.div
              className="fixed inset-0 bg-charcoal-950/50"
              onClick={() => setOpen(false)}
              aria-hidden="true"
              variants={DRAWER_BACKDROP}
              transition={QUICK}
            />
            <motion.div
              className="relative w-full max-w-xs bg-white h-full p-5 flex flex-col overflow-y-auto z-10"
              variants={DRAWER_PANEL}
              transition={PANEL}
            >
            <div className="flex items-center justify-between pb-4 border-b border-charcoal-100">
              <Image src={WORDMARK_BLACK} alt="Chudiwalas" width={2097} height={225} className="h-[18px] w-auto" />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="w-11 h-11 flex items-center justify-center text-charcoal-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <Link href="/shop" className="mt-4 py-3 text-base font-medium text-charcoal-950 border-b border-charcoal-100">
              All jewellery
            </Link>

            {/* Accordion: Category */}
            <button
              type="button"
              aria-expanded={drawerSection === "category"}
              onClick={() => setDrawerSection(drawerSection === "category" ? null : "category")}
              className="py-3 flex items-center justify-between text-base font-medium text-charcoal-950 border-b border-charcoal-100"
            >
              Shop by category
              <ChevronRight className={`w-4 h-4 transition-transform ${drawerSection === "category" ? "rotate-90" : ""}`} />
            </button>
            <AnimatePresence initial={false}>
              {drawerSection === "category" && (
                <motion.nav
                  className="flex flex-col bg-ivory-100/60 overflow-hidden"
                  aria-label="Categories"
                  initial={ACCORDION.initial}
                  animate={ACCORDION.animate}
                  exit={ACCORDION.exit}
                  transition={QUICK}
                >
                  {categories.map((c) => (
                    <Link key={c.slug} href={`/shop?category=${c.slug}`} className="py-2.5 pl-4 text-sm text-charcoal-800 border-b border-charcoal-100">
                      {c.label}
                    </Link>
                  ))}
                </motion.nav>
              )}
            </AnimatePresence>

            {/* Accordion: Collections */}
            <button
              type="button"
              aria-expanded={drawerSection === "collections"}
              onClick={() => setDrawerSection(drawerSection === "collections" ? null : "collections")}
              className="py-3 flex items-center justify-between text-base font-medium text-charcoal-950 border-b border-charcoal-100"
            >
              Shop by collection
              <ChevronRight className={`w-4 h-4 transition-transform ${drawerSection === "collections" ? "rotate-90" : ""}`} />
            </button>
            <AnimatePresence initial={false}>
              {drawerSection === "collections" && (
                <motion.nav
                  className="flex flex-col bg-ivory-100/60 overflow-hidden"
                  aria-label="Collections"
                  initial={ACCORDION.initial}
                  animate={ACCORDION.animate}
                  exit={ACCORDION.exit}
                  transition={QUICK}
                >
                  {collections.map((c) => (
                    <Link key={c.slug} href={`/collections/${c.slug}`} className="py-2.5 pl-4 text-sm text-charcoal-800 border-b border-charcoal-100">
                      {c.title}
                    </Link>
                  ))}
                  <Link href="/collections" className="py-2.5 pl-4 text-sm font-medium text-olive-700 border-b border-charcoal-100">
                    All collections
                  </Link>
                  {collections.length === 0 && <p className="py-2.5 pl-4 text-xs text-charcoal-500">No collections published yet.</p>}
                </motion.nav>
              )}
            </AnimatePresence>

            {PROMO_LINKS.filter((l) => l.href.startsWith("/shop")).map((l) => (
              <Link key={l.href} href={l.href} className="py-3 text-base text-charcoal-900 border-b border-charcoal-100">
                {l.label}
              </Link>
            ))}

            <p className="mt-5 text-[11px] text-charcoal-500 font-medium">More</p>
            <nav className="mt-2 flex flex-col" aria-label="More">
              {MORE_LINKS.map((c) => (
                <Link key={c.href} href={c.href} className="py-3 text-base text-charcoal-900 border-b border-charcoal-100">
                  {c.label}
                </Link>
              ))}
              <Link href="/wishlist" className="py-3 text-base text-charcoal-900 border-b border-charcoal-100 flex items-center justify-between">
                Wishlist {wishlistCount > 0 && <span className="text-xs text-orange-600 tabular-nums">{wishlistCount}</span>}
              </Link>
            </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
