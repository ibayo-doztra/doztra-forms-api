#!/bin/sh
# Crée la base de test à côté de la base de dev (premier démarrage du volume uniquement).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
CREATE DATABASE doztra_test OWNER "$POSTGRES_USER";
SQL
