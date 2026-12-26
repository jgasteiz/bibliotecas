.PHONY: setup dev dev-backend deploy-preview deploy-production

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
