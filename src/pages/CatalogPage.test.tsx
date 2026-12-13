import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPools } from "../lib/poolsApi";
import { fetchPokerClubs } from "../lib/pokerApi";
import { CatalogPage } from "./CatalogPage";

const { catalogState, ARBAT_POOL, POKER_CLUBS } = vi.hoisted(() => ({
  catalogState: { isLoading: false },
  ARBAT_POOL: {
    code: "abc123abc123abcd",
    name: "Арбат",
    address: "Композиторская улица, 17",
    city: "Москва",
    durationMinutes: 45,
    medCert: false,
    image: null,
    lat: null,
    lon: null,
    bookable: true,
    priceFrom: 650,
  },
  POKER_CLUBS: [
    {
      id: "club-1",
      name: "Friendly Green Edition",
      city: "Москва",
      address: "ул. Серпуховский Вал, 3",
      phone: null,
      logoUrl: null,
      description: "",
    },
    {
      id: "club-2",
      name: "Friendly - Самара",
      city: "Самара",
      address: "ул. Ульяновская, д.8",
      phone: null,
      logoUrl: null,
      description: "",
    },
  ],
}));

vi.mock("../contexts/PublicVenuesContext", () => ({
  usePublicVenues: () => ({
    catalogItems: [],
    error: null,
    refresh: vi.fn(),
    isLoading: catalogState.isLoading,
  }),
}));
vi.mock("../lib/partnerPromotions", () => ({
  fetchPublicPromotions: vi.fn(async () => []),
}));
vi.mock("../lib/poolsApi", () => ({
  fetchPools: vi.fn(async () => [ARBAT_POOL]),
  watchPoolPrices: vi.fn(() => () => {}),
}));
vi.mock("../lib/pokerApi", () => ({
  fetchPokerClubs: vi.fn(async () => POKER_CLUBS),
}));

function QueryProbe() {
  const [params] = useSearchParams();
  return <div data-testid="qs">{params.toString()}</div>;
}

function renderCatalog(path = "/catalog") {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <QueryProbe />
        <CatalogPage />
      </MemoryRouter>
    </HelmetProvider>,
  );
}

describe("CatalogPage chips and search", () => {
  afterEach(() => {
    cleanup();
    catalogState.isLoading = false;
    vi.mocked(fetchPools).mockImplementation(async () => [ARBAT_POOL]);
    vi.mocked(fetchPokerClubs).mockImplementation(async () => POKER_CLUBS);
  });

  it("пока нет данных показывает скелеты, шапка и чипы остаются", () => {
    catalogState.isLoading = true;
    vi.mocked(fetchPools).mockImplementation(() => new Promise(() => {}));
    vi.mocked(fetchPokerClubs).mockImplementation(() => new Promise(() => {}));
    renderCatalog();
    expect(screen.getByRole("heading", { name: "Все площадки" })).toBeInTheDocument();
    expect(document.querySelector(".catalog-filters")).toBeTruthy();
    expect(screen.getByRole("status", { name: /Ищем площадки/ })).toBeInTheDocument();
    expect(document.querySelectorAll(".venue-card-skeleton")).toHaveLength(6);
    expect(screen.queryByText("Нет площадок в этой категории")).toBeNull();
  });

  it("поиск по уже загруженной сетке не показывает лоадер", async () => {
    const user = userEvent.setup();
    renderCatalog();
    expect(await screen.findByRole("link", { name: /Арбат/ })).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/Поиск по названию/), "zzz-нет-такой");
    expect(screen.queryByRole("status", { name: /Ищем площадки/ })).toBeNull();
    expect(screen.getByTestId("catalog-empty")).toHaveTextContent(/ничего не найдено/);
    expect(screen.getByTestId("catalog-empty")).toHaveTextContent(/в нём пока нет площадок/);
  });

  it("город без площадок: понятное сообщение и сброс фильтров", async () => {
    const user = userEvent.setup();
    renderCatalog("/catalog?city=%D0%A1%D0%B0%D0%BD%D0%BA%D1%82-%D0%9F%D0%B5%D1%82%D0%B5%D1%80%D0%B1%D1%83%D1%80%D0%B3");
    const empty = await screen.findByTestId("catalog-empty");
    expect(empty).toHaveTextContent("В этом городе пока нет площадок.");
    await user.click(screen.getByRole("button", { name: "Показать все площадки" }));
    expect(await screen.findByRole("link", { name: /Арбат/ })).toBeInTheDocument();
    expect(screen.queryByTestId("catalog-empty")).toBeNull();
  });

  it("нет чипа акций и · 0, картинги не ставят type=sport", async () => {
    const user = userEvent.setup();
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={["/catalog"]}>
          <QueryProbe />
          <CatalogPage />
        </MemoryRouter>
      </HelmetProvider>,
    );

    expect(
      await screen.findByRole("link", { name: /Арбат/ }),
    ).toBeInTheDocument();
    const chips = [...document.querySelectorAll(".catalog-filters button")].map(
      (button) => button.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(chips.join(" ")).not.toMatch(/Акции/);
    expect(chips.some((label) => label?.includes("Покер · 2"))).toBe(true);
    expect((await screen.findAllByText("Запись")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Смотрим цену…")).toBeNull();
    expect(chips.join(" ")).not.toMatch(/· 0/);
    expect(chips.some((label) => label?.includes("Картинги · скоро"))).toBe(
      true,
    );
    expect(chips.some((label) => label?.includes("Лофты · скоро"))).toBe(true);
    expect(screen.queryByRole("button", { name: /Фильтры/ })).toBeNull();
    expect(screen.queryByText("Виды спорта")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Картинги · скоро/ }));
    expect(screen.getByTestId("qs").textContent ?? "").not.toContain(
      "type=sport",
    );
    expect(screen.getByRole("link", { name: /Арбат/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Лофты · скоро/ }));
    expect(screen.getByTestId("qs").textContent ?? "").not.toContain("type=loft");

    await user.click(screen.getByRole("button", { name: /Бассейны/ }));
    expect(screen.getByRole("link", { name: /Арбат/ })).toBeInTheDocument();
    expect(screen.queryByText("Нет площадок в этой категории")).toBeNull();

    await user.type(screen.getByPlaceholderText(/Поиск по названию/), "арб");
    await waitFor(() => {
      const qs = screen.getByTestId("qs").textContent ?? "";
      expect(qs).toContain("q=%D0%B0%D1%80%D0%B1");
      expect(qs).not.toContain("type=sport");
    });
    expect(screen.queryByText("Виды спорта")).toBeNull();
    expect(screen.queryByText("Виды спорта по запросу")).toBeNull();
  });

  it("на покере показывает чипы Москва и Самара и фильтрует клубы", async () => {
    const user = userEvent.setup();
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={["/catalog?type=poker"]}>
          <QueryProbe />
          <CatalogPage />
        </MemoryRouter>
      </HelmetProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Покер" })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toMatch(/Покер/)
      expect(document.title).not.toMatch(/бассейн/i)
    })
    expect(await screen.findByRole("link", { name: /Friendly Green Edition/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Friendly - Самара/ })).toBeInTheDocument();
    expect(screen.getByText("Города клубов")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Москва/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Самара/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Самара/ }));
    expect(screen.getByTestId("qs").textContent ?? "").toContain("pokerCity=");
    expect(screen.getByRole("link", { name: /Friendly - Самара/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Friendly Green Edition/ })).toBeNull();
  });

  it("город из поиска на главной фильтрует каталог при категории «Все»", async () => {
    renderCatalog("/catalog?city=%D0%9C%D0%BE%D1%81%D0%BA%D0%B2%D0%B0&poolCity=%D0%9C%D0%BE%D1%81%D0%BA%D0%B2%D0%B0");
    expect(await screen.findByRole("link", { name: /Арбат/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Friendly Green Edition/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Friendly - Самара/ })).toBeNull();
  });

  it("без города в запросе «Все» показывает площадки всех городов", async () => {
    renderCatalog("/catalog");
    expect(await screen.findByRole("link", { name: /Friendly - Самара/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Арбат/ })).toBeInTheDocument();
  });
});
