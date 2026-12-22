import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { SeoHead } from "../components/SeoHead";
import { MapPin, Calendar, Search, X, Sparkles } from "lucide-react";
import { Button } from "../components/ui/Button";
import { VenueCard } from "../components/ui/VenueCard";
import { usePublicVenues } from "../contexts/PublicVenuesContext";
import { fetchPools, watchPoolPrices, type PoolComplex } from "../lib/poolsApi";
import { fetchPokerClubs, type PokerClub } from "../lib/pokerApi";
import { poolImage, poolPriceLabel } from "../lib/poolVisuals";
import { sportChipsMatchingQuery } from "../data/sportTypes";
import { buildCatalogChips, catalogEmptyMessage, catalogItemMatchesCity, catalogSeoCopy, catalogTypeFromParam } from "../lib/catalogChips";
import { colors } from "../theme/tokens";
import {
  fetchPublicPromotions,
  type VenuePromotion,
} from "../lib/partnerPromotions";
import { VenueGridLoader } from "../components/ui/VenueLoaders";

type CatalogItem = {
  to: string;
  badge: string;
  title: string;
  location: string;
  description: string;
  price: string;
  pricePrefix?: string;
  rating: number | null;
  reviews?: number | null;
  gradient: string;
  image?: string;
  imageFit?: "cover" | "contain";
  type: "sport" | "loft" | "pool" | "meeting" | "poker";
  city?: string;
  sportTypeId?: string | null;
  promoBadge?: string | null;
  hasPromo?: boolean;
};

function itemMatchesSearch(item: CatalogItem, q: string): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  return (
    item.title.toLowerCase().includes(query) ||
    item.location.toLowerCase().includes(query) ||
    item.badge.toLowerCase().includes(query) ||
    item.description.toLowerCase().includes(query) ||
    sportChipsMatchingQuery(query).some((c) => c.id === item.sportTypeId)
  );
}

const SEARCH_URL_MS = 320;

export function CatalogPage() {
  const {
    catalogItems,
    error: catalogError,
    refresh,
    isLoading,
  } = usePublicVenues();
  const [params, setParams] = useSearchParams();
  const city = params.get("city") ?? "";
  const date = params.get("date") ?? "";
  const poolCity = params.get("poolCity") ?? "all";
  const pokerCity = params.get("pokerCity") ?? "all";
  const filter = catalogTypeFromParam(params.get("type"));
  const promosOnly = params.get("promo") === "1";
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [promoFeed, setPromoFeed] = useState<VenuePromotion[]>([]);
  const [livePools, setLivePools] = useState<PoolComplex[] | null>(null);
  const [clubs, setClubs] = useState<PokerClub[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetchPools()
      .then((rows) => {
        if (alive) setLivePools(rows);
      })
      .catch(() => {
        if (alive) setLivePools([]);
      });
    const stopPrices = watchPoolPrices((rows) => {
      if (alive) setLivePools(rows);
    });
    return () => {
      alive = false;
      stopPrices();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetchPokerClubs()
      .then((rows) => {
        if (alive) setClubs(rows);
      })
      .catch(() => {
        if (alive) setClubs([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicPromotions().then((list) => {
      if (!cancelled)
        setPromoFeed(list.filter((p) => p.isActive && p.isFeatured));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const poolItems = useMemo<CatalogItem[]>(
    () =>
      (livePools ?? []).map((p) => ({
        to: `/pools/${p.code}/`,
        badge: "🏊 Бассейн",
        title: p.name,
        location: p.city ? `${p.address} · ${p.city}` : p.address,
        description: p.medCert ? "Нужна медсправка" : "Без справки",
        city: p.city,
        price: poolPriceLabel(p),
        rating: null,
        reviews: 0,
        gradient: "linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)",
        image: poolImage(p) || undefined,
        type: "pool" as const,
        sportTypeId: "swimming",
      })),
    [livePools],
  );

  const pokerItems = useMemo<CatalogItem[]>(
    () =>
      (clubs ?? []).map((club) => ({
        to: `/poker/${club.id}/`,
        badge: "♠ Покер",
        title: club.name,
        location: club.city ? `${club.address} · ${club.city}` : club.address,
        description: "Турниры Friendly Poker",
        city: club.city,
        price: "Запись",
        pricePrefix: "",
        rating: null,
        reviews: 0,
        gradient: "linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)",
        image: club.logoUrl || undefined,
        imageFit: "contain" as const,
        type: "poker" as const,
      })),
    [clubs],
  );
  const partnerItems = useMemo<CatalogItem[]>(
    () =>
      catalogItems
        .filter((item) => item.type !== "poker")
        .map((item) => ({
        to: item.to,
        badge: item.badge,
        title: item.title,
        location: item.location,
        description: item.description ?? "",
        price: item.price,
        rating: item.rating,
        reviews: "reviews" in item ? (item.reviews ?? 0) : 0,
        gradient: item.gradient,
        image: item.image,
        type: item.type,
        sportTypeId:
          "sportTypeId" in item ? (item as CatalogItem).sportTypeId : null,
        promoBadge:
          "promoBadge" in item
            ? ((item as CatalogItem).promoBadge ?? null)
            : null,
        hasPromo:
          "hasPromo" in item
            ? Boolean((item as CatalogItem).hasPromo)
            : Boolean((item as CatalogItem).promoBadge),
      })),
    [catalogItems],
  );

  const allItems = useMemo(() => {
    const merged = [...partnerItems, ...poolItems, ...pokerItems];
    // Площадки с featured-акциями поднимаем вверх
    return merged.sort(
      (a, b) => Number(Boolean(b.promoBadge)) - Number(Boolean(a.promoBadge)),
    );
  }, [partnerItems, poolItems, pokerItems]);

  const filtered = useMemo(() => {
    let items = allItems;
    if (filter === "pool") items = items.filter((i) => i.type === "pool");
    if (filter === "poker") items = items.filter((i) => i.type === "poker");

    if (filter === "all" && city) {
      items = items.filter((i) => catalogItemMatchesCity(i, city));
    }

    if (filter === "pool" && poolCity !== "all") {
      items = items.filter((i) => i.city === poolCity);
    }
    if (filter === "poker" && pokerCity !== "all") {
      items = items.filter((i) => i.city === pokerCity);
    }

    if (search.trim()) {
      items = items.filter((i) => itemMatchesSearch(i, search));
    }

    if (promosOnly) {
      items = items.filter((i) => i.hasPromo || Boolean(i.promoBadge));
    }

    return items;
  }, [filter, city, poolCity, pokerCity, search, allItems, promosOnly]);

  const poolCities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pool of livePools ?? []) {
      const name = pool.city.trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"),
    );
  }, [livePools]);

  const pokerCities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const club of clubs ?? []) {
      const name = club.city.trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"),
    );
  }, [clubs]);

  const promoCount = allItems.filter((i) => i.hasPromo || i.promoBadge).length;
  const chips = buildCatalogChips({
    all: allItems.length,
    pool: allItems.filter((i) => i.type === "pool").length,
    poker: allItems.filter((i) => i.type === "poker").length,
    promo: promoCount,
  });

  function updateParams(patch: Record<string, string | null>, replace = false) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(patch)) {
          if (!value || value === "all") next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      replace ? { replace: true } : undefined,
    );
  }

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = search.trim();
      setParams(
        (prev) => {
          if ((prev.get("q") ?? "") === next) return prev;
          const paramsNext = new URLSearchParams(prev);
          if (next) paramsNext.set("q", next);
          else paramsNext.delete("q");
          return paramsNext;
        },
        { replace: true },
      );
    }, SEARCH_URL_MS);
    return () => window.clearTimeout(handle);
  }, [search, setParams]);

  function setPromosOnlyAndUrl(on: boolean) {
    updateParams({ promo: on ? "1" : null });
  }

  function setFilterAndUrl(id: string) {
    if (id !== "all" && id !== "pool" && id !== "poker") return;
    updateParams({
      type: id === "all" ? null : id,
      sport: null,
      poolCity: id === "pool" ? (poolCity === "all" ? null : poolCity) : null,
      pokerCity: id === "poker" ? (pokerCity === "all" ? null : pokerCity) : null,
    });
  }

  function setPoolCityAndUrl(cityName: string) {
    updateParams({
      type: "pool",
      poolCity: cityName === "all" ? null : cityName,
      pokerCity: null,
      sport: null,
    });
  }

  function setPokerCityAndUrl(cityName: string) {
    updateParams({
      type: "poker",
      pokerCity: cityName === "all" ? null : cityName,
      poolCity: null,
      sport: null,
    });
  }

  function resetCatalog() {
    setSearch("");
    setParams(new URLSearchParams());
  }

  function setSearchNow(value: string) {
    setSearch(value);
  }

  const poolsPending = livePools === null
  const clubsPending = clubs === null
  const awaitingFilter =
    filter === "pool"
      ? poolsPending
      : filter === "poker"
        ? clubsPending
        : isLoading || poolsPending || clubsPending
  const showGridLoader = filtered.length === 0 && awaitingFilter

  const seo = catalogSeoCopy(filter)

  const dateLabel = date
    ? new Date(date + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
      })
    : null;

  return (
    <div
      className="site-container"
      style={{ paddingTop: 40, paddingBottom: 80 }}
    >
      <SeoHead
        title={seo.tab}
        description={seo.description}
        path={filter === "all" ? "/catalog/" : `/catalog/?type=${filter}`}
      />
      {/* Шаг 2 тура: заголовок + поиск + чипы — всё до сетки карточек */}
      <div data-guide="site-catalog-toolbar" style={{ display: "block" }}>
        <h1
          className="page-title"
          style={{ fontSize: 36, fontWeight: 800, marginBottom: 8 }}
        >
          {seo.heading}
        </h1>
        <p style={{ color: colors.muted, fontSize: 16, marginBottom: 16 }}>
          {seo.kicker}
        </p>
        {catalogError && (
          <div
            style={{
              marginBottom: 16,
              padding: "12px 14px",
              borderRadius: 12,
              background: "rgba(239,68,68,0.12)",
              border: "1px solid rgba(239,68,68,0.3)",
              color: "#fca5a5",
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span style={{ flex: 1 }}>{catalogError}</span>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={isLoading}
              style={{
                border: "none",
                borderRadius: 8,
                padding: "6px 12px",
                background: "rgba(255,255,255,0.08)",
                color: "#f1f5f9",
                fontSize: 12,
                fontWeight: 600,
                cursor: isLoading ? "wait" : "pointer",
                fontFamily: "inherit",
              }}
            >
              Повторить
            </button>
          </div>
        )}
        {(city || dateLabel) && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              marginBottom: 20,
            }}
          >
            {city && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 14px",
                  borderRadius: 100,
                  background: colors.greenDim,
                  fontSize: 13,
                  fontWeight: 600,
                  color: colors.green,
                }}
              >
                <MapPin size={14} /> {city}
              </span>
            )}
            {dateLabel && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 14px",
                  borderRadius: 100,
                  background: "rgba(59,130,246,0.15)",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#3B82F6",
                }}
              >
                <Calendar size={14} /> {dateLabel}
              </span>
            )}
          </div>
        )}

        {promoFeed.length > 0 && (
          <div
            style={{
              marginBottom: 22,
              padding: "16px 18px",
              borderRadius: 18,
              background:
                "linear-gradient(135deg, rgba(249,115,22,0.16), rgba(234,88,12,0.06))",
              border: "1px solid rgba(249,115,22,0.28)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <Sparkles size={16} color="#fb923c" />
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: "#fb923c",
                  letterSpacing: "0.04em",
                }}
              >
                АКЦИИ СЕЙЧАС
              </span>
            </div>
            <div
              style={{
                display: "flex",
                gap: 10,
                overflowX: "auto",
                paddingBottom: 4,
              }}
            >
              {promoFeed.slice(0, 8).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPromosOnlyAndUrl(true)}
                  style={{
                    flex: "0 0 auto",
                    minWidth: 180,
                    padding: "12px 14px",
                    borderRadius: 14,
                    border: "1px solid rgba(255,255,255,0.08)",
                    background: "rgba(15,23,42,0.45)",
                    color: "#e2e8f0",
                    textAlign: "left",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: "#fb923c",
                      marginBottom: 4,
                    }}
                  >
                    {p.discountPercent ? `−${p.discountPercent}%` : "Акция"}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{p.title}</div>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                    {p.venueName}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ position: "relative", maxWidth: 480, marginBottom: 18 }}>
          <Search
            size={16}
            color={colors.muted}
            style={{
              position: "absolute",
              left: 14,
              top: "50%",
              transform: "translateY(-50%)",
            }}
          />
          <input
            value={search}
            onChange={(e) => setSearchNow(e.target.value)}
            placeholder="Поиск по названию или городу…"
            style={{
              width: "100%",
              padding: "13px 40px",
              borderRadius: 14,
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              color: colors.text,
              fontSize: 14,
              outline: "none",
              boxSizing: "border-box",
              fontFamily: "inherit",
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearchNow("")}
              style={{
                position: "absolute",
                right: 12,
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: colors.muted,
                display: "flex",
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div
          className="catalog-filters"
          style={filter === "pool" ? { marginBottom: 14 } : undefined}
        >
          {chips.map((chip) => {
            const active =
              chip.id === "promo" ? promosOnly : filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                disabled={chip.disabled}
                aria-disabled={chip.disabled || undefined}
                onClick={() => {
                  if (chip.disabled) return;
                  if (chip.id === "promo") setPromosOnlyAndUrl(!promosOnly);
                  else setFilterAndUrl(chip.id);
                }}
                className={`catalog-filter-chip ${active ? "catalog-filter-chip--active" : ""} ${chip.disabled ? "catalog-filter-chip--soon" : ""}`}
                style={
                  chip.id === "promo" && !promosOnly
                    ? { borderColor: "rgba(249,115,22,0.35)", color: "#fb923c" }
                    : undefined
                }
              >
                <span>{chip.emoji}</span> {chip.label}
              </button>
            );
          })}
        </div>

        {filter === "pool" && poolCities.length > 0 && (
          <div className="catalog-city-filters">
            <div className="catalog-city-filters-label">Города бассейнов</div>
            {(livePools?.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => setPoolCityAndUrl("all")}
                className={`catalog-filter-chip catalog-filter-chip--city ${poolCity === "all" ? "catalog-filter-chip--active" : ""}`}
              >
                Все города · {livePools?.length ?? 0}
              </button>
            )}
            {poolCities.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setPoolCityAndUrl(name)}
                className={`catalog-filter-chip catalog-filter-chip--city ${poolCity === name ? "catalog-filter-chip--active" : ""}`}
              >
                {name} · {count}
              </button>
            ))}
          </div>
        )}
        {filter === "poker" && pokerCities.length > 0 && (
          <div className="catalog-city-filters">
            <div className="catalog-city-filters-label">Города клубов</div>
            <button
              type="button"
              onClick={() => setPokerCityAndUrl("all")}
              className={`catalog-filter-chip catalog-filter-chip--city ${pokerCity === "all" ? "catalog-filter-chip--active" : ""}`}
            >
              Все города · {clubs?.length ?? 0}
            </button>
            {pokerCities.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setPokerCityAndUrl(name)}
                className={`catalog-filter-chip catalog-filter-chip--city ${pokerCity === name ? "catalog-filter-chip--active" : ""}`}
              >
                {name} · {count}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Без layout: фильтр и поиск меняют список сразу, карточки не тянутся */}
      {showGridLoader ? (
        <div style={{ marginTop: 20 }}>
          <VenueGridLoader />
        </div>
      ) : (
        <>
          <div className="site-grid-catalog" style={{ marginTop: 20 }}>
            {filtered.map((item, i) => (
              <VenueCard
                key={item.to}
                {...item}
                image={item.image}
                variant="featured"
                delay={0}
                animateIn={false}
                dataGuide={i === 0 ? "site-catalog-first-card" : undefined}
              />
            ))}
          </div>
          {filtered.length === 0 && (
            <div style={{ textAlign: "center", color: colors.muted, padding: 48 }} data-testid="catalog-empty">
              <p style={{ margin: "0 auto 16px", maxWidth: 440, lineHeight: 1.5 }}>
                {catalogEmptyMessage({ filter, city, poolCity, pokerCity, search, promosOnly })}
              </p>
              <Button variant="ghost" size="sm" onClick={resetCatalog}>
                Показать все площадки
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
