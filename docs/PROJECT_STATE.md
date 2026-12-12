# BookinGo: состояние проекта (снимок 2026-12-12)

Документ описывает, как проект устроен и как выкатывается на самом деле. Секретов здесь нет и быть не должно.
Всё, что помечено «проверено по коду», подтверждено чтением репозитория. Что нельзя проверить из репозитория, помечено отдельно.

## Режим: ТЕСТОВЫЙ

Проект сейчас работает в тестовом режиме: реальные брони никуда по-настоящему не уходят, платежи только тестовые.
Это заявление владельца проекта. В репозитории оно не закодировано, и подтвердить его одним кодом нельзя (см. ниже).

### Что проверено по коду

- Фронтенд (React + Vite, PWA) ходит на API через `API_BASE = '/api'` (`src/config/api.ts`). Тот же origin, nginx проксирует `/api` на бэкенд.
- Флаг `VITE_DEMO_MODE` (`src/demo/demoMode.ts`, `src/config/features.ts`):
  - `true`: брони, партнёрские данные и акции хранятся только в браузере (`src/demo/demoStore.ts`, ключ localStorage `bookingo.demo.v2`).
    Запросы к серверу не уходят, оплата ЮKassa пропускается (`LoftBookingPage`, `SportBookingPage`: `if (!isDemoMode()) redirectToYookassa(...)`).
  - `false`: брони создаются через реальный API (`src/lib/clientBookings.ts`) и после создания клиент уходит на оплату ЮKassa.
- В `.env.example` и `.env.demo` стоит `VITE_DEMO_MODE=false`. Какое значение было у реального прод-билда, из репозитория неизвестно: `.env.stage` и `dist*` в git не входят.
- Флаги отзывов `VITE_FEATURE_VENUE_REVIEWS` и `VITE_FEATURE_CLIENT_REVIEWS` по умолчанию `false`.
- Платежи ЮKassa (`scripts/backend/yookassaPayments.js`, серверная часть, копируется на сервер в `/opt/bookingo-api/src`):
  - платёж создаётся только если заданы переменные окружения `YOOKASSA_SHOP_ID` и `YOOKASSA_SECRET_KEY`; секреты берутся из env, в код не зашиты;
  - создаётся платёж с `capture: true` и redirect-подтверждением, `return_url` по умолчанию `https://bookingo.ru/booking/payment-result` (либо разрешённый origin);
  - статус брони меняется только после запроса `GET /payments/{id}` в ЮKassa и по webhook `POST /api/payments/yookassa/webhook`;
  - неоплаченная онлайн-бронь держится 10 минут (`paymentHold.js`, `PAYMENT_HOLD_MS`), потом снимается с причиной `payment_timeout`.
- Уведомления менеджерам о новых бронях идут в Telegram (`scripts/backend/telegramNotify.js`): токен бота и прокси задаются через env.

### Что из репозитория проверить нельзя

- Тестовый магазин ЮKassa или боевой. Режим определяет пара `YOOKASSA_SHOP_ID` / `YOOKASSA_SECRET_KEY` в `.env` на сервере (`/opt/bookingo-api/.env`), а тестовый магазин настраивается в личном кабинете ЮKassa.
  В коде явного переключателя test/live нет: в комментарии к модулю написано «test/live», и то, какой режим включён, определяет только выданная пара ключей.
- Значение `VITE_DEMO_MODE` в реально развёрнутой сборке в `/var/www/bookingo`.
- Что происходит с бронями в базе на проде: они пишутся в PostgreSQL на сервере, и «никуда по-настоящему не уходят» сейчас держится на договорённости, а не на коде.
  Реально наружу уходят: запись в БД, платёж в ЮKassa и Telegram-уведомление менеджеру.

Рекомендуется: до выхода из тестового режима проверить на сервере ключи ЮKassa (тестовый магазин), `VITE_DEMO_MODE` в сборке и наличие боевых токенов Telegram.

## Как деплоится прод (по истории и скриптам, без секретов)

- GitHub CI нет: нет `.github/`, GitLab/Circle и т. п. От Vercel остались `vercel.json` и `.vercelignore`. Проект Vercel `pwa-app` по-прежнему привязан к репозиторию на GitHub и собирает каждый push (превью-проверка на PR), но на прод (`bookingo.ru`) это не выкатывается.
- Прод и stage работают на собственном VPS в России. Домены: `bookingo.ru`, `www.bookingo.ru`, `stage.bookingo.ru`, `demo.bookingo.ru` (DNS у reg.ru). Веб-сервер nginx, сертификаты Let's Encrypt (certbot).
- Фронтенд: сборка (`vite build`) и копирование статических файлов в `/var/www/bookingo/` (`cp -R dist/* /var/www/bookingo/`). На сервере также лежит клон репозитория в `/var/www/pwa-app`. Деплой делается вручную по SSH, git push его не запускает.
- Бэкенд: Node.js в `/opt/bookingo-api`, процесс под pm2 с именем `bookingo-api`; перезапуск командой `pm2 restart bookingo-api --update-env`. SQL-миграции лежат в `scripts/migrate_*.sql`.
- Бэкенд-модули из `scripts/backend/` и патчи `scripts/deploy_*.py`, `scripts/patch_*.py` рассчитаны на запуск на сервере: они копируют файлы в `/opt/bookingo-api/src`, делают резервную копию `index.js` (`.bak_*`) и вносят правки.
- Следствие: `git push` на GitHub и выкладка на прод независимы. Прод может отличаться от любого коммита GitHub. Эта ветка (`snapshot/prod-2026-12-12`) фиксирует локальное состояние, из которого, по всей видимости, и делалась выкладка.

## Известные проблемы

- Проверки сборки: `npm test` (191/191), `npm run lint` (без ошибок и предупреждений) и `npm run build` (`tsc -b && vite build`) проходят.
- Несколько `react-hooks/set-state-in-effect` оставлены с `eslint-disable-next-line` и пояснением в коде: `GuideTourCard`, `AddressAutocomplete`, `useVenueSlots`, `PartnerDashboardPage` (синхронизация состояния с DOM или внешним запросом, переписывание изменило бы поведение).
- В `eslint.config.js` правило `react-refresh/only-export-components` отключено для `src/contexts/**` (провайдер и хук контекста в одном файле; правило влияет только на HMR в dev).
- В снимок не включены: `.cursor/` (локальные инструменты агентов), `.env.stage`, `dist*`, `scripts/tmp_*` (временные stage-скрипты, содержат тестовые учётные данные и адрес сервера), `scripts/__pycache__`.
