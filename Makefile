.PHONY: setup dev dev-backend deploy-preview deploy-production db import refresh refresh-deploy

CATALOGUE_DATABASE_URL ?= postgresql://127.0.0.1:5432/bibliotecas

setup:
	npm ci

dev:
	npm run dev

dev-backend:
	aws amplifygen3 local run

DEPLOY_PROFILE ?= bibliotecas-deploy

deploy-preview:
	aws amplifygen3 deploy --profile $(DEPLOY_PROFILE) --yes

deploy-production:
	aws amplifygen3 deploy --profile $(DEPLOY_PROFILE) --env production --yes

db:
	createdb -h 127.0.0.1 bibliotecas
	psql -h 127.0.0.1 -d bibliotecas -v ON_ERROR_STOP=1 -f scripts/local-catalogue.sql

import:
	@test -n "$(DUMP)" || { echo "usage: make import DUMP=path/to/absysnet_Aq.gz"; exit 1; }
	DATABASE_URL="$(CATALOGUE_DATABASE_URL)" node scripts/import-catalogue.js "$(DUMP)"

refresh:
	DATABASE_URL="$(CATALOGUE_DATABASE_URL)" node scripts/import-catalogue.js --refresh

refresh-deploy:
	ops/refresh/deploy.sh
