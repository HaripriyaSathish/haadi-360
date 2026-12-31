# Used by Render. Step 1 builds the website, step 2 runs it with PHP and Apache.
FROM node:22-alpine AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY backend/public/ /app/backend/public/
RUN npm run build

FROM php:8.2-apache
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev \
 && docker-php-ext-install pdo_pgsql && rm -rf /var/lib/apt/lists/* \
 && a2enmod rewrite headers \
 && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY deploy/php.ini "$PHP_INI_DIR/conf.d/haadi.ini"
COPY deploy/apache.conf /etc/apache2/sites-available/000-default.conf
RUN echo 'Listen ${PORT}' > /etc/apache2/ports.conf
COPY backend/ /var/www/backend/
COPY --from=build /app/backend/public/assets /var/www/backend/public/assets
COPY --from=build /app/backend/public/app.html /var/www/backend/public/app.html
RUN mkdir -p /var/www/backend/storage/sessions /var/www/backend/storage/resumes \
 && chown -R www-data:www-data /var/www/backend/storage /var/www/backend/public/uploads
ENV PORT=10000
EXPOSE 10000
# setup.php adds anything missing in the database and never overwrites content
CMD ["sh", "-c", "php /var/www/backend/setup.php || echo 'Database setup did not run'; exec apache2-foreground"]
