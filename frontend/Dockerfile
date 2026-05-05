# --- Build Stage ---
FROM node:20-alpine AS builder
WORKDIR /app

# Copy dependency definitions and use standard install (which is more fault-tolerant)
COPY package*.json ./
RUN npm cache clean --force && npm install --legacy-peer-deps

# Copy the rest of the application source
COPY . .

# Build the project (generates the static files)
RUN npm run build

# --- Production Stage ---
FROM nginx:1.27-alpine

# Copy the built static files from the builder stage to Nginx
# (Change 'dist' to 'build' if your React/Vite app outputs to /build)
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy the custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]