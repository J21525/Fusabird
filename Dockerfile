# Build stage
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runtime stage
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
# The nginx image renders templates at startup, replacing ${NAVIDROME_URL}
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV NAVIDROME_URL=http://navidrome:4533
EXPOSE 80
