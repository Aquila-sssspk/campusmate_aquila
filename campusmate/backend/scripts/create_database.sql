-- Run once as the MySQL root user:
--   mysql -u root -p < scripts/create_database.sql

CREATE DATABASE IF NOT EXISTS campusmate
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'campusmate'@'localhost' IDENTIFIED BY 'campusmate_password';
CREATE USER IF NOT EXISTS 'campusmate'@'%' IDENTIFIED BY 'campusmate_password';

GRANT ALL PRIVILEGES ON campusmate.* TO 'campusmate'@'localhost';
GRANT ALL PRIVILEGES ON campusmate.* TO 'campusmate'@'%';

-- Lets `python manage.py test` create and drop its test database.
GRANT ALL PRIVILEGES ON test_campusmate.* TO 'campusmate'@'localhost';
GRANT ALL PRIVILEGES ON test_campusmate.* TO 'campusmate'@'%';

FLUSH PRIVILEGES;
