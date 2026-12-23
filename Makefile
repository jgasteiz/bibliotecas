.PHONY: setup dev deploy-preview deploy-production

setup:
	npm ci

dev:
	npm run dev

deploy-preview:
	aws amplifygen3 deploy --yes

deploy-production:
	aws amplifygen3 deploy --env production --yes
