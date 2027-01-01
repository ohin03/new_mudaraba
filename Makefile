# Mudaraba — Docker helper targets (see README "Common Commands")
COMPOSE = docker compose

.PHONY: start stop down reset rebuild dev serve migrate fresh seed-demo seed-clean \
        test pint stan build logs shell shell-db

## start: build + start postgres, app, nginx
start:
	$(COMPOSE) up -d --build

## serve: fast bare-metal dev server (opcache + 4 workers), PORT=8081 make serve
serve:
	bash scripts/serve-dev.sh --port=$(or $(PORT),8000)

## stop: stop containers (keep data)
stop:
	$(COMPOSE) stop

## down: stop + remove containers (keep DB volume)
down:
	$(COMPOSE) down

## reset: full reset — wipes DB volume + seed marker, then starts fresh
reset:
	$(COMPOSE) down -v
	rm -f storage/app/.seeded
	$(COMPOSE) up -d --build

## rebuild: rebuild images from scratch (no cache)
rebuild:
	$(COMPOSE) build --no-cache
	$(COMPOSE) up -d

## dev: also start the Vite HMR server (profile "dev")
dev:
	$(COMPOSE) --profile dev up -d

## migrate: run pending migrations
migrate:
	$(COMPOSE) exec app php artisan migrate --force

## fresh: wipe + migrate + seed (DatabaseSeeder -> CleanStartSeeder)
fresh:
	$(COMPOSE) exec app php artisan migrate:fresh --seed --force

## seed-demo: load the canonical July 2026 "For Sajid" reference data
seed-demo:
	$(COMPOSE) exec app php artisan db:seed --class=July2026Seeder --force

## seed-clean: back to the empty state (login + menus only)
seed-clean:
	$(COMPOSE) exec app php artisan db:seed --class=CleanStartSeeder --force

## test: run the Pest test suite
test:
	$(COMPOSE) exec app php artisan test

## pint: run the Pint formatter
pint:
	$(COMPOSE) exec app vendor/bin/pint

## stan: run Larastan static analysis
stan:
	$(COMPOSE) exec app vendor/bin/phpstan analyse

## build: build the frontend production bundle (inside the node container)
build:
	$(COMPOSE) --profile dev exec node sh -c "npm run build"

## logs: tail all container logs
logs:
	$(COMPOSE) logs -f --tail 100

## shell: shell into the PHP container
shell:
	$(COMPOSE) exec app sh

## shell-db: connect to PostgreSQL via psql
shell-db:
	$(COMPOSE) exec postgres psql -U mudaraba -d mudaraba
