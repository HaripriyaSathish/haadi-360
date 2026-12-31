-- Haadi 360 database schema for PostgreSQL (Neon, used on Render). Keep it in step with schema.sql (MySQL).
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  totp_secret VARCHAR(255) NULL,
  totp_enabled SMALLINT NOT NULL DEFAULT 0,
  totp_last_step BIGINT NOT NULL DEFAULT 0,
  recovery_codes JSON NULL,
  password_changed SMALLINT NOT NULL DEFAULT 0,
  session_version INT NOT NULL DEFAULT 1,
  last_login_at TIMESTAMP(0) NULL,
  created_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE TABLE IF NOT EXISTS pages (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(50) NOT NULL UNIQUE,
  title VARCHAR(100) NOT NULL,
  path VARCHAR(100) NULL,
  meta_title VARCHAR(120) NOT NULL DEFAULT '',
  meta_description VARCHAR(320) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE TABLE IF NOT EXISTS sections (
  id SERIAL PRIMARY KEY,
  page_id INT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  section_key VARCHAR(50) NOT NULL,
  content JSON NOT NULL,
  is_visible SMALLINT NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata'),
  UNIQUE (page_id, section_key)
);
CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(50) PRIMARY KEY,
  setting_value JSON NOT NULL,
  updated_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE TABLE IF NOT EXISTS media (
  id SERIAL PRIMARY KEY,
  url VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(190) NOT NULL,
  mime VARCHAR(60) NOT NULL,
  size_bytes INT NOT NULL,
  width INT NULL,
  height INT NULL,
  created_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  organization VARCHAR(120) NULL,
  email VARCHAR(190) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  service VARCHAR(150) NOT NULL,
  subject VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  is_read SMALLINT NOT NULL DEFAULT 0,
  mail_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(190) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  location VARCHAR(120) NULL,
  area VARCHAR(150) NOT NULL,
  employment_type VARCHAR(80) NULL,
  qualification VARCHAR(120) NULL,
  experience DECIMAL(4,1) NULL,
  resume_file VARCHAR(100) NULL,
  resume_name VARCHAR(190) NULL,
  message TEXT NULL,
  is_read SMALLINT NOT NULL DEFAULT 0,
  mail_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE TABLE IF NOT EXISTS rate_limits (
  id BIGSERIAL PRIMARY KEY,
  bucket VARCHAR(40) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  created_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
CREATE INDEX IF NOT EXISTS rate_limits_lookup ON rate_limits (bucket, ip, created_at);
CREATE TABLE IF NOT EXISTS activity_log (
  id BIGSERIAL PRIMARY KEY,
  admin_id INT NULL,
  action VARCHAR(190) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  created_at TIMESTAMP(0) NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')
);
-- Uploaded images and resumes: Render empties its disk on every deploy, so the files are kept here too
CREATE TABLE IF NOT EXISTS files (
  path VARCHAR(255) PRIMARY KEY,
  data BYTEA NOT NULL
);
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := NOW() AT TIME ZONE 'Asia/Kolkata'; RETURN NEW; END $$;
CREATE OR REPLACE TRIGGER pages_touch BEFORE UPDATE ON pages FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE OR REPLACE TRIGGER sections_touch BEFORE UPDATE ON sections FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE OR REPLACE TRIGGER settings_touch BEFORE UPDATE ON settings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
