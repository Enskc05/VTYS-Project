-- ── Viewer rolü (gözetmen girişi) ─────────────────────────────
CREATE ROLE sinav_viewer_role NOLOGIN;

-- Şema erişimi (view'ları okuyabilmek için USAGE gerekir)
GRANT USAGE ON SCHEMA public TO sinav_viewer_role;

GRANT SELECT ON vw_sinav_programi  TO sinav_viewer_role;
GRANT SELECT ON vw_gozetmen_yuku   TO sinav_viewer_role;
GRANT SELECT ON vw_derslik_durum   TO sinav_viewer_role;
GRANT SELECT ON vw_donem_cakisma   TO sinav_viewer_role;

-- Tablolara doğrudan erişimi engelle (DENY)
REVOKE ALL ON sinavlar            FROM PUBLIC;
REVOKE ALL ON gozetmen_atamalari  FROM PUBLIC;
REVOKE ALL ON log_tablosu         FROM PUBLIC;
REVOKE ALL ON kullanicilar        FROM PUBLIC;   -- şifre tablosu gizli

-- ── Viewer kullanıcısı ─────────────────────────────────────────
CREATE USER sinav_viewer WITH PASSWORD 'Viewer1234!';
GRANT sinav_viewer_role TO sinav_viewer;

-- ── Admin kullanıcısı (docker-compose'daki sinav_admin) ────────
-- sinav_admin zaten SUPERUSER olarak oluşturuldu (POSTGRES_USER)
-- Ek olarak explicit grant:
GRANT ALL PRIVILEGES ON ALL TABLES    IN SCHEMA public TO sinav_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO sinav_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO sinav_admin;
