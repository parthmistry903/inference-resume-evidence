.PHONY: up down reset seed test eval logs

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

# Measure the document engine on 1,330 generated resumes. Takes about 7 minutes and needs no Docker
eval:
	cd backend && node src/seed/eval.ts rules
	cd backend && node src/seed/eval.ts ocr-clean
	cd backend && node src/seed/eval.ts ocr-attacks

logs:
	docker compose logs --follow api parser worker

.env:
	cp .env.example .env
