import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Search, MapPin, Calendar, LayoutGrid } from "lucide-react";
import { SelectMenu } from "./SelectMenu";
import { DatePickerField } from "./DatePickerField";
import { colors } from "../../theme/tokens";
import { LAUNCH_PARTNERS_COUNT } from "../../lib/partnerShowcase";
import { ruPlural } from "../../utils/ruPlural";
import {
  fetchPools,
  watchPoolPrices,
  type PoolComplex,
} from "../../lib/poolsApi";
import {
  HERO_CATEGORIES,
  heroCatalogPath,
  todayIso,
  uniquePoolCities,
} from "../../lib/heroSearchQuery";

function useLivePools() {
  const [pools, setPools] = useState<PoolComplex[]>([]);
  useEffect(() => {
    let alive = true;
    fetchPools()
      .then((rows) => {
        if (alive) setPools(rows);
      })
      .catch(() => {
        if (alive) setPools([]);
      });
    const stop = watchPoolPrices((rows) => {
      if (alive) setPools(rows);
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return pools;
}

export function HeroSearch() {
  const navigate = useNavigate();
  const pools = useLivePools();
  const cities = useMemo(
    () => uniquePoolCities(pools.map((pool) => pool.city)),
    [pools],
  );
  const [cityChoice, setCityChoice] = useState("");
  const city = cities.includes(cityChoice)
    ? cityChoice
    : cities.includes("Москва")
      ? "Москва"
      : (cities[0] ?? "");
  const [date, setDate] = useState(() => todayIso());
  const [category, setCategory] = useState("all");

  function handleSearch(e?: React.FormEvent) {
    e?.preventDefault();
    const path = heroCatalogPath(category, city, date);
    if (path) navigate(path);
  }

  const cityOptions = cities.map((name) => ({ value: name, label: name }));

  return (
      <motion.form
        data-guide="site-hero-search"
        onSubmit={handleSearch}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="hero-search"
      >
        <div className="hero-search-fields">
          <div className="hero-search-field">
            <SelectMenu
              label="Город"
              icon={<MapPin size={13} color={colors.green} />}
              value={city}
              options={cityOptions}
              onChange={setCityChoice}
              accent={colors.green}
            />
          </div>

          <div className="hero-search-field">
            <DatePickerField
              label="Дата"
              icon={<Calendar size={13} color={colors.blue} />}
              value={date}
              onChange={setDate}
            />
          </div>

          <div className="hero-search-field hero-search-field--last">
            <SelectMenu
              label="Категория"
              icon={<LayoutGrid size={13} color={colors.orange} />}
              value={category}
              options={HERO_CATEGORIES}
              onChange={setCategory}
              accent={colors.orange}
            />
          </div>
        </div>

        <motion.button
          type="submit"
          className="hero-search-btn"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <Search size={20} />
          <span>Найти площадки</span>
        </motion.button>
      </motion.form>
  );
}

export function HeroStats({ poolCount = 0, pokerClubCount = 0 }: { poolCount?: number; pokerClubCount?: number }) {
  const stats = [
    {
      value: String(LAUNCH_PARTNERS_COUNT),
      label: ruPlural(LAUNCH_PARTNERS_COUNT, "Партнёр", "Партнёра", "Партнёров"),
    },
    ...(poolCount > 0
      ? [{ value: String(poolCount), label: ruPlural(poolCount, "Бассейн", "Бассейна", "Бассейнов") }]
      : []),
    ...(pokerClubCount > 0
      ? [{ value: String(pokerClubCount), label: ruPlural(pokerClubCount, "Покер-клуб", "Покер-клуба", "Покер-клубов") }]
      : []),
  ];
  return (
    <motion.div
      className="hero-stats"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.55 }}
    >
      {stats.map((stat, index) => (
        <div key={stat.label} className="hero-stat-cluster">
          {index > 0 && <div className="hero-stat-divider" aria-hidden="true" />}
          <div className="hero-stat-item">
            <p className="hero-stat-value">{stat.value}</p>
            <p className="hero-stat-label">{stat.label}</p>
          </div>
        </div>
      ))}
    </motion.div>
  );
}
