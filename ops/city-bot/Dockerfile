# Build from a reviewed, sanitized export. No private services, browser profile
# or host node_modules are copied. The lock check runs before npm downloads.
FROM node:24-bookworm-slim
WORKDIR /opt/city
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright
COPY package.json package-lock.json ./
COPY ops/city-bot/entry.mjs ./ops/city-bot/
RUN node ops/city-bot/entry.mjs --check-lock \
 && npm ci --include=dev --ignore-scripts --no-audit --no-fund \
 && node node_modules/playwright/cli.js install --with-deps --only-shell chromium \
 && npm cache clean --force \
 && rm -rf /var/lib/apt/lists/*

# Only /opt/city/site is served. The supervisor, bot and evidence are siblings.
COPY index.html ./site/
COPY src/ ./site/src/
COPY public/ ./site/public/
COPY tools/city-bot.mjs ./tools/
RUN install -d -o node -g node -m 0700 inbox inbox/logs inbox/city-bot-shots
ENV HOME=/tmp/home NODE_ENV=development VITE_PUBLIC_GAME=1
USER node
RUN node ops/city-bot/entry.mjs --check-image
CMD ["node","ops/city-bot/entry.mjs"]
