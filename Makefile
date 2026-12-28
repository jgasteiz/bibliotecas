.PHONY: setup dev dev-backend deploy-preview deploy-production import

setup:
	npm ci

dev:
	npm run dev

dev-backend:
	aws amplifygen3 local run

deploy-preview:
	aws amplifygen3 deploy --yes

deploy-production:
	aws amplifygen3 deploy --env production --yes

import:
	@test -n "$(DUMP)" || { echo "usage: make import DUMP=path/to/absysnet_Aq.gz"; exit 1; }
	DATABASE_URL="$$(aws amplifygen3 local db token --output text --query data.uri)" node scripts/import-catalogue.js "$(DUMP)"
