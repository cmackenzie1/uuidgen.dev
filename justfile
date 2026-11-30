default:
    @just --list

dev:
    pnpm dev

fmt:
    pnpm biome format --write .

lint:
    pnpm biome lint --write .

deploy:
    pnpm deploy
