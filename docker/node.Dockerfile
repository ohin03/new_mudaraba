# Mudaraba — Node container for the optional Vite dev server (profile "dev").
# The repo is bind-mounted at /var/www/html; node_modules is installed on
# first run directly on the mount.

FROM node:22-alpine

WORKDIR /var/www/html

# npm install (if node_modules is missing) then run the Vite dev server.
# vite.config.ts already sets host 0.0.0.0, port 5173, hmr on localhost:5173.
CMD ["sh", "-c", "[ -d node_modules ] || npm install --no-audit --no-fund; exec npm run dev -- --host 0.0.0.0 --port 5173 --strictPort"]
