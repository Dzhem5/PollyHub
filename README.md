# PollHub

> A clean, modern platform to create, share, and vote on polls.

PollHub is a lightweight, single-page polling app built with vanilla JavaScript and Bootstrap. It connects to Supabase for authentication, real-time data, and file storage. No heavy frontend framework — just fast, readable code and a smooth user experience.

---

## Features

- **Create polls** with custom questions and multiple options.
- **Vote on active surveys** and see results update in real time.
- **Browse public polls** in the discover feed.
- **Review your history** with a personal poll and vote dashboard.
- **Built-in system polls** managed by admins, separate from user-created polls.
- **User avatars** uploaded securely through Supabase Storage.
- **Responsive layout** powered by Bootstrap 5.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Vanilla JavaScript (ES modules) |
| Styling | Bootstrap 5 + Bootstrap Icons |
| Build tool | Vite |
| Backend | Supabase (Auth, PostgreSQL, Realtime, Storage) |

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) or Node.js 18+
- A Supabase project with the required tables and policies (see `supabase/migrations/`)

### Install dependencies

```bash
bun install
```

### Environment variables

Create a `.env` file in the project root with your Supabase credentials:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### Run the development server

```bash
bun dev
```

The app will be available at `http://localhost:8080`.

### Build for production

```bash
bun run build
```

---

## Project Structure

```
.
├── public/                # Static assets (favicon, images, etc.)
├── src/
│   ├── components/        # Shared UI components (header, footer)
│   ├── lib/               # Router, Supabase client, database helpers
│   ├── pages/             # Route-based pages, each with .html, .css, .js
│   ├── styles/            # Global and theme styles
│   ├── main.js            # App entry point
│   └── supabase.js        # Supabase client setup
├── supabase/
│   └── migrations/        # Database schema and seed data
├── index.html             # Shell page
├── vite.config.js
└── package.json
```

---

## Available Scripts

| Script | Description |
|--------|-------------|
| `bun dev` | Start the Vite dev server |
| `bun run build` | Build the app for production |
| `bun run build:dev` | Build in development mode |
| `bun run preview` | Preview the production build locally |

---

## Design

PollHub uses a clean, airy visual style with a soft background, modern blue accents, and plenty of whitespace. The goal is to keep the interface distraction-free so users can focus on creating and answering polls.

---

## License

[MIT](LICENSE)
