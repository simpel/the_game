#!/bin/sh
# Points the dev server (and `pnpm verifier:local`) at the local Supabase stack: writes .env.development.local
# from `supabase status`. Vite reads that file only in dev, so production builds keep the online project.
set -e
supabase status -o env \
  --override-name api.url=VITE_SUPABASE_URL \
  --override-name auth.publishable_key=VITE_SUPABASE_KEY \
  --override-name auth.secret_key=SUPABASE_SECRET_KEY 2>/dev/null \
  | grep -E '^(VITE_SUPABASE_URL|VITE_SUPABASE_KEY|SUPABASE_SECRET_KEY)=' > .env.development.local
sed -n 's/^VITE_SUPABASE_URL=/SUPABASE_URL=/p' .env.development.local >> .env.development.local
echo "local Supabase is on; restart pnpm dev to pick it up"
