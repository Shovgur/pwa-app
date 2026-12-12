import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HeroSearch } from "./HeroSearch";
import { todayIso } from "../../lib/heroSearchQuery";

const pools = [
  {
    code: "abc123abc123abcd",
    name: "Арбат",
    address: "Композиторская, 17",
    city: "Москва",
    durationMinutes: 45,
    medCert: false,
    image: null,
    lat: null,
    lon: null,
    bookable: true,
    priceFrom: 650,
  },
  {
    code: "def456def456def4",
    name: "Омский",
    address: "Ленина, 1",
    city: "Омск",
    durationMinutes: 45,
    medCert: false,
    image: null,
    lat: null,
    lon: null,
    bookable: true,
    priceFrom: 400,
  },
];

vi.mock("../../lib/poolsApi", () => ({
  fetchPools: vi.fn(async () => pools),
  watchPoolPrices: vi.fn(() => () => {}),
}));

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="loc">
      {location.pathname}
      {location.search}
    </div>
  );
}

describe("HeroSearch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("дата сегодня, disabled категория не уходит в query", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <HeroSearch />
        <LocationProbe />
      </MemoryRouter>,
    );

    const today = new Date();
    const label = today.toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    expect(screen.queryByText(/10 июня 2026/)).toBeNull();
    expect(todayIso()).not.toBe("2026-06-10");

    await user.click(screen.getByRole("button", { name: "Все" }));
    const loft = await screen.findByRole("option", { name: /Лофты/ });
    expect(loft).toBeDisabled();
    await user.click(loft);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Москва" }),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Найти площадки/ }));

    const loc = screen.getByTestId("loc").textContent ?? "";
    expect(loc).toContain("/catalog?");
    expect(loc).toContain("type=pool");
    expect(loc).toContain(`date=${todayIso()}`);
    expect(loc).not.toContain("type=loft");
    expect(loc).not.toContain("type=sport");
    expect(loc).not.toContain("sport=");
  });
});
