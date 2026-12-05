# It’s tiiime — Тайный Санта в живом 3D ASCII

Камерный веб-сервис для игры в **Тайного Санту** с друзьями (от 3 до 60 участников) с процедурной 3D ASCII-ёлкой в реальном времени, постпроцессинг-свечением, GPU-частицами и синхронной 4-актовой жеребьёвкой.

## Стек
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `three`, `postprocessing`, `three.quarks`, `motion`, `animejs`, `tweakpane`, `lucide-react`, `qrcode.react`
- **Backend:** Node.js, Express 5, Socket.IO, Zod
- **Хранилище:** PostgreSQL (`DATABASE_URL`, нативная поддержка на Layero) с автоматическим локальным фолбэком `.data/rooms.json` (TTL комнат — 30 дней)
- **Офлайн-ассеты:** `assets-pipeline/manim/generate_assets.py` (генерирует векторные SVG в `public/assets/manim/`)

## Быстрый локальный старт

```bash
npm install
npm run dev
```

- Клиент Vite: `http://localhost:5173`
- Сервер API + Socket.IO: `http://localhost:3000`
- Healthcheck: `GET /api/health`

### Полезные команды
- `npm run typecheck` — строгая проверка TypeScript (клиент + сервер)
- `npm test` — unit-тесты алгоритма беспорядка (3 и 60 игроков, исключения) и приватности комнат
- `npm run build` — сборка статики (`dist/`) и сервера (`dist-server/index.js`)
- `npm start` — запуск единого production-сервера на `process.env.PORT || 3000`
- `npm run manim:assets` — перегенерация SVG-ассетов (`fourier-star.svg`, `derangement-cycle.svg`, `favicon.svg`)

### Motion Lab (`Shift + D` или `?lab=1`)
Скрытая панель Tweakpane позволяет в реальном времени менять размер ячейки ASCII, набор символов, скорость вращения, Bloom, дизеринг, плотность снега, частицы `three.quarks`, тему (*Midnight Pine*, *Monochrome Frost*, *Amber Terminal*) и тестировать анимацию рассыпания ёлки.

---

## Деплой на Layero (`app.layero.ru`)

Единый Node-сервер отдаёт собранную статику `dist/` и обслуживает REST API + WebSocket на одном порту `process.env.PORT || 3000`.

### Вариант 1: Через GitHub на [app.layero.ru](https://app.layero.ru/)
1. Запушьте репозиторий в GitHub (`myxastar2010-cloud/It-s-tiiime`).
2. В личном кабинете **app.layero.ru** выберите **«Создать проект» → «Импорт из репозитория»**.
3. Добавьте базу PostgreSQL и пропишите переменную окружения `DATABASE_URL` в настройках проекта (опционально: без неё сервер также запустится с локальным хранилищем).
4. Команды сборки и запуска определяются из `package.json`:
   - Build: `npm run build`
   - Start: `npm start`

### Вариант 2: Из терминала через Layero CLI
```bash
npm run build
npx layero@latest deploy
```
