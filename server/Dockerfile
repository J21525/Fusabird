# Built from the repository root: docker build -f server/Dockerfile .

# Web client
FROM node:22-alpine AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Server
FROM rust:1-alpine AS server
RUN apk add --no-cache musl-dev
WORKDIR /app
COPY server/Cargo.toml server/Cargo.lock ./
# Dependencies are compiled in their own layer, so changing the code doesn't rebuild them
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked && rm -r src
COPY server/ .
RUN touch src/main.rs && cargo build --release --locked

FROM alpine:3
RUN apk add --no-cache ffmpeg && adduser -D -u 1000 app && mkdir /data && chown app /data
COPY --from=server /app/target/release/refurbished-server /usr/local/bin/
COPY --from=web /app/dist /web
ENV MUSIC_DIR=/music VIDEOS_DIR=/videos DATA_DIR=/data WEB_DIR=/web
USER app
VOLUME /data
EXPOSE 4534
HEALTHCHECK CMD wget -qO- http://127.0.0.1:4534/health || exit 1
CMD ["refurbished-server"]
