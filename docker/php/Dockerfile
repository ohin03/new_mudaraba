# Mudaraba — PHP 8.4-FPM (Laravel 13) application container
# Built by docker-compose.yml. The repo is bind-mounted at runtime to
# /var/www/html, so vendor/ is installed by docker/php/entrypoint.sh on
# first boot (keeps the image small and the code editable).

FROM php:8.4-fpm-alpine

# System packages needed by the PHP extensions and composer installs
#   bash       -> entrypoint / dev shell
#   git, unzip -> composer (dist archives + vcs fallback)
#   libzip     -> ext-zip        (phpoffice/phpspreadsheet)
#   icu        -> ext-intl       (Carbon / NumberFormatter / validation)
#   libpng/jpeg/freetype -> ext-gd (phpspreadsheet, dompdf)
#   postgresql-dev -> ext-pgsql / ext-pdo_pgsql
RUN apk add --no-cache \
        bash \
        git \
        unzip \
        libzip-dev \
        icu-dev \
        libpng-dev \
        libjpeg-turbo-dev \
        freetype-dev \
        postgresql-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" \
        bcmath \
        gd \
        intl \
        opcache \
        pcntl \
        pdo_pgsql \
        pgsql \
        zip

# Composer 2 (install runs in the entrypoint, not at build time)
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_MEMORY_LIMIT=-1

# PHP settings tuned for Laravel + spreadsheet/PDF exports
COPY docker/php/php.ini /usr/local/etc/php/conf.d/99-mudaraba.ini

# First-run bootstrap: .env, composer install, app key, migrations, seed
COPY docker/php/entrypoint.sh /usr/local/bin/mudaraba-entrypoint
RUN chmod +x /usr/local/bin/mudaraba-entrypoint

WORKDIR /var/www/html

ENTRYPOINT ["mudaraba-entrypoint"]
CMD ["php-fpm"]
