.PHONY: up down reset seed ats test e2e eval eval-evidence logs

# Build and start everything, then wait until every part is healthy
up: .env
	docker compose up --build --detach --wait

down:
	docker compose down

# Delete all local data and start again from nothing
reset: .env
	docker compose down --volumes
	$(MAKE) up

# Create the demo users, five jobs and 63 resumes, all through the real pipeline. Takes about two minutes
seed:
	docker compose exec api node src/seed/seed.ts

# Act as an ATS: send five signed webhooks to the newest open job
ats:
	docker compose exec api node src/seed/ats.ts

# Needs `make up` first: the tests use the real MongoDB, S3, SQS and Firebase
test:
	npm run typecheck
	npm run lint
	npm test

# Click through the site in a real browser. Needs `make up` and `make seed`, and once: npx playwright install chromium
e2e:
	npm run build
	npm run e2e

# Measure the document engine on 1,330 generated resumes. Takes about 7 minutes and needs no Docker
eval:
	cd backend && node src/seed/eval.ts rules
	cd backend && node src/seed/eval.ts ocr-clean
	cd backend && node src/seed/eval.ts ocr-attacks

# Measure the evidence step on 30 resumes, with the model if there is a key. Needs `make up` first.
# A free key takes about 80 calls and 15 minutes or more; without a key it takes seconds
eval-evidence:
	docker compose exec worker node src/seed/eval-evidence.ts

logs:
	docker compose logs --follow api parser worker

.env:
	cp .env.example .env
