.PHONY: up down reset seed test logs

# Build and start everything, then wait until every part is healthy
up: .env
	docker compose up --build --detach --wait

down:
	docker compose down

# Delete all local data and start again from nothing
reset: .env
	docker compose down --volumes
	$(MAKE) up

# Create the demo users
seed:
	docker compose exec api node src/seed/seed.ts

# Needs `make up` first: the tests use the real MongoDB, S3, SQS and Firebase
test:
	npm run typecheck
	npm run lint
	npm test

logs:
	docker compose logs --follow api parser worker

.env:
	cp .env.example .env
