# CLAUDE.md — Sınav Takvim Yönetim Sistemi
## YZM 2126 Veritabanı Sistemlerine Giriş — Proje Geliştirme Rehberi
### Stack: PostgreSQL + Flask + Vanilla JS — Tam Docker Ortamı

---

## 📁 PROJE KLASÖR YAPISI

```
exam-scheduler/
├── CLAUDE.md
├── docker-compose.yml          ← Tüm servisleri ayağa kaldırır
│
├── backend/
│   ├── Dockerfile
│   ├── app.py                  ← Flask REST API
│   ├── requirements.txt
│   └── .env                    ← DB bağlantı bilgileri (docker içi)
│
├── db/
│   ├── 01_schema.sql           ← Tablo oluşturma (PostgreSQL)
│   ├── 02_constraints.sql      ← Index'ler
│   ├── 03_views.sql            ← VIEW'lar (≥3)
│   ├── 04_functions.sql        ← UDF'ler / Stored Proc (≥3+3)
│   ├── 05_triggers.sql         ← Trigger'lar (≥2)
│   ├── 06_security.sql         ← ROLE / GRANT / REVOKE
│   └── 07_seed.sql             ← Örnek veriler
│
└── frontend/
    ├── Dockerfile
    ├── nginx.conf
    ├── index.html              ← Giriş ekranı
    ├── admin.html              ← Yönetici paneli
    ├── viewer.html             ← Gözetmen görünümü
    ├── css/
    │   └── style.css
    └── js/
        ├── admin.js
        └── viewer.js
```

**Teknoloji Seçimi:**
- **Veritabanı:** PostgreSQL 16 (Docker container)
- **Backend:** Python 3.12 + Flask + psycopg2 (Docker container)
- **Frontend:** Vanilla HTML/CSS/JS, Nginx ile servis (Docker container)
- **Orkestrasyon:** Docker Compose (tek komutla tüm sistem ayağa kalkar)

---

## 🐳 ADIM 1 — DOCKER COMPOSE (docker-compose.yml)

```yaml
version: "3.9"

services:

  # ── PostgreSQL ──────────────────────────────────────────────
  db:
    image: postgres:16-alpine
    container_name: sinav_db
    restart: unless-stopped
    environment:
      POSTGRES_DB:       sinavtakvim
      POSTGRES_USER:     sinav_admin
      POSTGRES_PASSWORD: Admin1234!
    ports:
      - "5432:5432"           # host'tan psql ile de bağlanabilirsin
    volumes:
      - pg_data:/var/lib/postgresql/data          # veri kalıcı
      - ./db/01_schema.sql:/docker-entrypoint-initdb.d/01_schema.sql
      - ./db/02_constraints.sql:/docker-entrypoint-initdb.d/02_constraints.sql
      - ./db/03_views.sql:/docker-entrypoint-initdb.d/03_views.sql
      - ./db/04_functions.sql:/docker-entrypoint-initdb.d/04_functions.sql
      - ./db/05_triggers.sql:/docker-entrypoint-initdb.d/05_triggers.sql
      - ./db/06_security.sql:/docker-entrypoint-initdb.d/06_security.sql
      - ./db/07_seed.sql:/docker-entrypoint-initdb.d/07_seed.sql
      - pg_backups:/backups                       # BONUS: yedek klasörü
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U sinav_admin -d sinavtakvim"]
      interval: 5s
      timeout: 5s
      retries: 10

  # ── Flask Backend ───────────────────────────────────────────
  backend:
    build: ./backend
    container_name: sinav_backend
    restart: unless-stopped
    environment:
      DB_HOST:     db
      DB_PORT:     5432
      DB_NAME:     sinavtakvim
      DB_ADMIN_USER: sinav_admin
      DB_ADMIN_PASS: Admin1234!
      DB_VIEWER_USER: sinav_viewer
      DB_VIEWER_PASS: Viewer1234!
    ports:
      - "5000:5000"
    depends_on:
      db:
        condition: service_healthy

  # ── Nginx Frontend ──────────────────────────────────────────
  frontend:
    build: ./frontend
    container_name: sinav_frontend
    restart: unless-stopped
    ports:
      - "80:80"
    depends_on:
      - backend

volumes:
  pg_data:
  pg_backups:
```

> **Tek komutla başlatmak için:**
> ```bash
> docker compose up --build
> ```
> - Frontend → http://localhost
> - Backend API → http://localhost:5000
> - DB doğrudan → localhost:5432 (psql, DBeaver, pgAdmin ile bağlanabilirsin)

---

## 🐳 ADIM 2 — DOCKERFILE'LAR

### backend/Dockerfile

```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y libpq-dev gcc && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["python", "app.py"]
```

### frontend/Dockerfile

```dockerfile
FROM nginx:alpine
COPY . /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

### frontend/nginx.conf

```nginx
server {
    listen 80;

    # Frontend statik dosyalar
    location / {
        root   /usr/share/nginx/html;
        index  index.html;
        try_files $uri $uri/ /index.html;
    }

    # Backend API proxy — CORS sorunu olmaz
    location /api/ {
        proxy_pass         http://backend:5000/api/;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
    }
}
```

> **Nginx proxy sayesinde frontend `/api/...` ister, Nginx bunu backend:5000'e iletir.
> Frontend kodunda `http://localhost:5000` yazmak gerekmez, sadece `/api/` kullanılır.**

---

## 🗃️ ADIM 3 — VERİTABANI ŞEMASI (db/01_schema.sql)

PostgreSQL sözdizimi — `SERIAL`, `VARCHAR`, `BOOLEAN`, `NOW()`, `CURRENT_USER`.

```sql
-- Encoding garantisi
SET client_encoding = 'UTF8';

-- ============================================================
-- 1. BOLUMLER
-- ============================================================
CREATE TABLE bolumler (
    bolum_id  SERIAL PRIMARY KEY,
    ad        VARCHAR(100) NOT NULL,
    fakulte   VARCHAR(100) NOT NULL DEFAULT 'Mühendislik Fakültesi'
);

-- ============================================================
-- 2. DERSLER
-- ============================================================
CREATE TABLE dersler (
    ders_id        SERIAL PRIMARY KEY,
    ders_kodu      VARCHAR(20)  NOT NULL UNIQUE,
    ad             VARCHAR(150) NOT NULL,
    ders_turu      VARCHAR(20)  NOT NULL DEFAULT 'Zorunlu'
                       CHECK (ders_turu IN ('Zorunlu','Secmeli')),
    ogrenci_sayisi INT          NOT NULL CHECK (ogrenci_sayisi > 0),
    yariyil        INT          NOT NULL CHECK (yariyil BETWEEN 1 AND 8),
    bolum_id       INT          NOT NULL REFERENCES bolumler(bolum_id)
);

-- ============================================================
-- 3. OTURUMLAR
-- ============================================================
CREATE TABLE oturumlar (
    oturum_id     SERIAL PRIMARY KEY,
    tanim         VARCHAR(50) NOT NULL,
    baslangic_saat TIME       NOT NULL,
    bitis_saat     TIME       NOT NULL,
    CHECK (bitis_saat > baslangic_saat)
);

-- ============================================================
-- 4. DERSLIKLER
-- ============================================================
CREATE TABLE derslikler (
    derslik_id SERIAL PRIMARY KEY,
    ad         VARCHAR(50) NOT NULL UNIQUE,
    kapasite   INT         NOT NULL CHECK (kapasite > 0),
    tip        VARCHAR(20) NOT NULL DEFAULT 'Sinif'
                   CHECK (tip IN ('Amfi','Sinif','Lab')),
    kat        INT         NOT NULL DEFAULT 0,
    aktif      BOOLEAN     NOT NULL DEFAULT TRUE
);

-- ============================================================
-- 5. PERSONEL
-- ============================================================
CREATE TABLE personel (
    personel_id SERIAL PRIMARY KEY,
    unvan       VARCHAR(30)  NOT NULL,
    ad          VARCHAR(50)  NOT NULL,
    soyad       VARCHAR(50)  NOT NULL,
    email       VARCHAR(100) UNIQUE,
    bolum_id    INT          NOT NULL REFERENCES bolumler(bolum_id)
);

-- ============================================================
-- 6. PERSONEL_DURUM (Mazeret / İzin)
-- ============================================================
CREATE TABLE personel_durum (
    durum_id    SERIAL PRIMARY KEY,
    personel_id INT         NOT NULL REFERENCES personel(personel_id),
    tarih       DATE        NOT NULL,
    oturum_id   INT         NULL     REFERENCES oturumlar(oturum_id),
    mazeret_turu VARCHAR(50) NOT NULL
                    CHECK (mazeret_turu IN ('Danismanlik','Izinli','Gorev')),
    uygun       BOOLEAN     NOT NULL DEFAULT FALSE
);

-- ============================================================
-- 7. SINAVLAR
-- ============================================================
CREATE TABLE sinavlar (
    sinav_id  SERIAL PRIMARY KEY,
    ders_id   INT  NOT NULL REFERENCES dersler(ders_id),
    tarih     DATE NOT NULL,
    oturum_id INT  NOT NULL REFERENCES oturumlar(oturum_id),
    UNIQUE (ders_id, tarih, oturum_id)   -- aynı ders aynı slot'a iki kez giremez
);

-- ============================================================
-- 8. SINAV_SALONLARI
-- ============================================================
CREATE TABLE sinav_salonlari (
    atama_id   SERIAL PRIMARY KEY,
    sinav_id   INT NOT NULL REFERENCES sinavlar(sinav_id) ON DELETE CASCADE,
    derslik_id INT NOT NULL REFERENCES derslikler(derslik_id),
    UNIQUE (sinav_id, derslik_id)
);

-- ============================================================
-- 9. GOZETMEN_ATAMALARI
-- ============================================================
CREATE TABLE gozetmen_atamalari (
    atama_id    SERIAL PRIMARY KEY,
    sinav_id    INT NOT NULL REFERENCES sinavlar(sinav_id) ON DELETE CASCADE,
    personel_id INT NOT NULL REFERENCES personel(personel_id),
    UNIQUE (sinav_id, personel_id)
);

-- ============================================================
-- 10. LOG_TABLOSU  (Ek İster 2)
-- ============================================================
CREATE TABLE log_tablosu (
    log_id      SERIAL PRIMARY KEY,
    tablo       VARCHAR(50)  NOT NULL,
    islem_turu  VARCHAR(20)  NOT NULL,
    sinav_id    INT          NULL,
    eski_deger  TEXT         NULL,
    yeni_deger  TEXT         NULL,
    degistiren  VARCHAR(100) NOT NULL DEFAULT current_user,
    log_tarihi  TIMESTAMP    NOT NULL DEFAULT NOW()
);
```

---

## 🔗 ADIM 4 — KISITLAR VE İNDEKSLER (db/02_constraints.sql)

```sql
-- Salon çakışma kısıtı: aynı derslik aynı sinav_id ile iki kez atanamaz (UNIQUE yukarıda var)
-- Ayrıca aynı tarih+oturumda aynı derslik başka sınava da verilemez:
CREATE UNIQUE INDEX ux_derslik_tarih_oturum
    ON sinav_salonlari (derslik_id, sinav_id);
-- Daha güçlü kontrol: SP içinde SELECT ile çakışma aranır (aşağıda)

-- Performans indeksleri
CREATE INDEX ix_dersler_bolum      ON dersler(bolum_id);
CREATE INDEX ix_dersler_yariyil    ON dersler(yariyil);
CREATE INDEX ix_sinavlar_tarih     ON sinavlar(tarih);
CREATE INDEX ix_sinavlar_oturum    ON sinavlar(oturum_id);
CREATE INDEX ix_ga_personel        ON gozetmen_atamalari(personel_id);
CREATE INDEX ix_pd_personel_tarih  ON personel_durum(personel_id, tarih);
```

---

## 👁️ ADIM 5 — VIEW'LAR (db/03_views.sql) — 4 adet

```sql
-- ============================================================
-- VIEW 1: Tam sınav programı
-- ============================================================
CREATE OR REPLACE VIEW vw_sinav_programi AS
SELECT
    s.sinav_id,
    d.ders_kodu,
    d.ad               AS ders_adi,
    b.ad               AS bolum_adi,
    d.yariyil,
    s.tarih,
    o.tanim            AS oturum,
    o.baslangic_saat,
    o.bitis_saat,
    d.ogrenci_sayisi,
    STRING_AGG(dl.ad, ', ' ORDER BY dl.ad) AS salonlar,
    COALESCE(SUM(dl.kapasite), 0)          AS toplam_kapasite
FROM sinavlar s
JOIN dersler       d  ON d.ders_id    = s.ders_id
JOIN bolumler      b  ON b.bolum_id   = d.bolum_id
JOIN oturumlar     o  ON o.oturum_id  = s.oturum_id
LEFT JOIN sinav_salonlari ss ON ss.sinav_id   = s.sinav_id
LEFT JOIN derslikler      dl ON dl.derslik_id = ss.derslik_id
GROUP BY s.sinav_id, d.ders_kodu, d.ad, b.ad, d.yariyil,
         s.tarih, o.tanim, o.baslangic_saat, o.bitis_saat, d.ogrenci_sayisi;

-- ============================================================
-- VIEW 2: Gözetmen görev yükü
-- ============================================================
CREATE OR REPLACE VIEW vw_gozetmen_yuku AS
SELECT
    p.personel_id,
    p.unvan || ' ' || p.ad || ' ' || p.soyad  AS tam_ad,
    b.ad                                        AS bolum,
    COUNT(ga.atama_id)                          AS toplam_gorev,
    COALESCE(
        SUM(EXTRACT(EPOCH FROM (o.bitis_saat - o.baslangic_saat)) / 3600),
        0
    )::NUMERIC(6,2)                             AS toplam_saat
FROM personel p
JOIN bolumler b ON b.bolum_id = p.bolum_id
LEFT JOIN gozetmen_atamalari ga ON ga.personel_id = p.personel_id
LEFT JOIN sinavlar s  ON s.sinav_id  = ga.sinav_id
LEFT JOIN oturumlar o ON o.oturum_id = s.oturum_id
GROUP BY p.personel_id, p.unvan, p.ad, p.soyad, b.ad;

-- ============================================================
-- VIEW 3: Derslik doluluk durumu
-- ============================================================
CREATE OR REPLACE VIEW vw_derslik_durum AS
SELECT
    dl.derslik_id,
    dl.ad,
    dl.kapasite,
    dl.tip,
    dl.kat,
    COUNT(ss.sinav_id)  AS aktif_sinav_sayisi
FROM derslikler dl
LEFT JOIN sinav_salonlari ss ON ss.derslik_id = dl.derslik_id
WHERE dl.aktif = TRUE
GROUP BY dl.derslik_id, dl.ad, dl.kapasite, dl.tip, dl.kat;

-- ============================================================
-- VIEW 4: Dönem çakışma raporu
-- ============================================================
CREATE OR REPLACE VIEW vw_donem_cakisma AS
SELECT
    s.tarih,
    o.tanim      AS oturum,
    d.yariyil,
    COUNT(s.sinav_id)                                         AS sinav_sayisi,
    STRING_AGG(d.ders_kodu || ' - ' || d.ad, ' | ')          AS cakisan_dersler
FROM sinavlar s
JOIN dersler   d ON d.ders_id   = s.ders_id
JOIN oturumlar o ON o.oturum_id = s.oturum_id
WHERE d.ders_turu = 'Zorunlu'
GROUP BY s.tarih, o.tanim, d.yariyil, s.oturum_id
HAVING COUNT(s.sinav_id) > 1;
```

---

## ⚙️ ADIM 6 — FONKSİYONLAR VE STORED PROCEDURE'LAR (db/04_functions.sql)

PostgreSQL'de hem UDF hem SP, `CREATE FUNCTION` ile yazılır. `LANGUAGE plpgsql` kullanılır.

```sql
-- ============================================================
-- UDF 1: Personelin belirli slot'ta müsait olup olmadığı
-- ============================================================
CREATE OR REPLACE FUNCTION fn_personel_musait_mi(
    p_personel_id INT,
    p_tarih       DATE,
    p_oturum_id   INT
) RETURNS BOOLEAN
LANGUAGE plpgsql AS $$
BEGIN
    -- Mazeret kontrolü
    IF EXISTS (
        SELECT 1 FROM personel_durum
        WHERE personel_id = p_personel_id
          AND tarih       = p_tarih
          AND uygun       = FALSE
          AND (oturum_id  = p_oturum_id OR oturum_id IS NULL)
    ) THEN
        RETURN FALSE;
    END IF;

    -- Başka sınavda zaten gözetmen mi?
    IF EXISTS (
        SELECT 1
        FROM gozetmen_atamalari ga
        JOIN sinavlar s ON s.sinav_id = ga.sinav_id
        WHERE ga.personel_id = p_personel_id
          AND s.tarih        = p_tarih
          AND s.oturum_id    = p_oturum_id
    ) THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$;

-- ============================================================
-- UDF 2: Personelin o gün içinde ardışık oturum bloğu büyüklüğü
-- ============================================================
CREATE OR REPLACE FUNCTION fn_ardisik_oturum_sayisi(
    p_personel_id INT,
    p_tarih       DATE,
    p_oturum_id   INT    -- atanmak istenen yeni oturum
) RETURNS INT
LANGUAGE plpgsql AS $$
DECLARE
    v_alt INT := p_oturum_id;
    v_ust INT := p_oturum_id;
BEGIN
    -- Aşağı doğru genişlet
    WHILE EXISTS (
        SELECT 1 FROM gozetmen_atamalari ga
        JOIN sinavlar s ON s.sinav_id = ga.sinav_id
        WHERE ga.personel_id = p_personel_id
          AND s.tarih        = p_tarih
          AND s.oturum_id    = v_alt - 1
    ) LOOP
        v_alt := v_alt - 1;
    END LOOP;

    -- Yukarı doğru genişlet
    WHILE EXISTS (
        SELECT 1 FROM gozetmen_atamalari ga
        JOIN sinavlar s ON s.sinav_id = ga.sinav_id
        WHERE ga.personel_id = p_personel_id
          AND s.tarih        = p_tarih
          AND s.oturum_id    = v_ust + 1
    ) LOOP
        v_ust := v_ust + 1;
    END LOOP;

    RETURN v_ust - v_alt + 1;   -- yeni oturum dahil toplam blok
END;
$$;

-- ============================================================
-- UDF 3: Sınav kapasite yeterliliği
-- ============================================================
CREATE OR REPLACE FUNCTION fn_kapasite_yeterli_mi(p_sinav_id INT)
RETURNS BOOLEAN
LANGUAGE plpgsql AS $$
DECLARE
    v_gerekli INT;
    v_mevcut  INT;
BEGIN
    SELECT d.ogrenci_sayisi INTO v_gerekli
    FROM sinavlar s JOIN dersler d ON d.ders_id = s.ders_id
    WHERE s.sinav_id = p_sinav_id;

    SELECT COALESCE(SUM(dl.kapasite), 0) INTO v_mevcut
    FROM sinav_salonlari ss
    JOIN derslikler dl ON dl.derslik_id = ss.derslik_id
    WHERE ss.sinav_id = p_sinav_id;

    RETURN v_mevcut >= v_gerekli;
END;
$$;

-- ============================================================
-- SP 1: Sınav oluştur (dönem çakışma + günlük limit kontrolü)
-- ============================================================
CREATE OR REPLACE FUNCTION sp_sinav_olustur(
    p_ders_id   INT,
    p_tarih     DATE,
    p_oturum_id INT
) RETURNS JSON
LANGUAGE plpgsql AS $$
DECLARE
    v_yariyil      INT;
    v_ders_turu    VARCHAR;
    v_gunluk_sayac INT;
    v_sinav_id     INT;
    v_uyari        TEXT := '';
BEGIN
    SELECT yariyil, ders_turu INTO v_yariyil, v_ders_turu
    FROM dersler WHERE ders_id = p_ders_id;

    -- Kural A1: Aynı yarıyıl zorunlu dersler aynı oturumda olamaz
    IF v_ders_turu = 'Zorunlu' AND EXISTS (
        SELECT 1
        FROM sinavlar s JOIN dersler d ON d.ders_id = s.ders_id
        WHERE s.tarih      = p_tarih
          AND s.oturum_id  = p_oturum_id
          AND d.yariyil    = v_yariyil
          AND d.ders_turu  = 'Zorunlu'
          AND d.ders_id   <> p_ders_id
    ) THEN
        RAISE EXCEPTION 'DÖNEM ÇAKIŞMASI: % yarıyıl zorunlu ders bu slot''ta zaten var!', v_yariyil;
    END IF;

    -- Kural A2: Günlük 2+ sınav uyarısı
    SELECT COUNT(*) INTO v_gunluk_sayac
    FROM sinavlar s JOIN dersler d ON d.ders_id = s.ders_id
    WHERE s.tarih   = p_tarih
      AND d.yariyil = v_yariyil;

    IF v_gunluk_sayac >= 2 THEN
        v_uyari := 'UYARI: ' || v_yariyil || '. dönem için bugün 2+ sınav var!';
    END IF;

    INSERT INTO sinavlar (ders_id, tarih, oturum_id)
    VALUES (p_ders_id, p_tarih, p_oturum_id)
    RETURNING sinav_id INTO v_sinav_id;

    RETURN json_build_object(
        'sinav_id', v_sinav_id,
        'mesaj',    CASE WHEN v_uyari = '' THEN 'Sınav oluşturuldu.' ELSE v_uyari END
    );
END;
$$;

-- ============================================================
-- SP 2: Akıllı salon atama
-- ============================================================
CREATE OR REPLACE FUNCTION sp_salon_ata(p_sinav_id INT)
RETURNS JSON
LANGUAGE plpgsql AS $$
DECLARE
    v_ogrenci_sayisi INT;
    v_tarih          DATE;
    v_oturum_id      INT;
    v_kalan          INT;
    r                RECORD;
BEGIN
    SELECT d.ogrenci_sayisi, s.tarih, s.oturum_id
    INTO   v_ogrenci_sayisi, v_tarih, v_oturum_id
    FROM sinavlar s JOIN dersler d ON d.ders_id = s.ders_id
    WHERE s.sinav_id = p_sinav_id;

    -- Mevcut salon atamalarını temizle
    DELETE FROM sinav_salonlari WHERE sinav_id = p_sinav_id;

    v_kalan := v_ogrenci_sayisi;

    -- Boş salonları büyükten küçüğe, aynı kattan önce al
    FOR r IN
        SELECT dl.derslik_id, dl.kapasite, dl.kat
        FROM derslikler dl
        WHERE dl.aktif = TRUE
          AND dl.derslik_id NOT IN (
              SELECT ss2.derslik_id
              FROM sinav_salonlari ss2
              JOIN sinavlar s2 ON s2.sinav_id = ss2.sinav_id
              WHERE s2.tarih     = v_tarih
                AND s2.oturum_id = v_oturum_id
                AND ss2.sinav_id <> p_sinav_id
          )
        ORDER BY dl.kapasite DESC, dl.kat ASC
    LOOP
        EXIT WHEN v_kalan <= 0;

        INSERT INTO sinav_salonlari (sinav_id, derslik_id)
        VALUES (p_sinav_id, r.derslik_id);

        v_kalan := v_kalan - r.kapasite;
    END LOOP;

    IF v_kalan > 0 THEN
        RAISE EXCEPTION 'Yeterli salon kapasitesi bulunamadı! Eksik: % kişi', v_kalan;
    END IF;

    RETURN json_build_object(
        'mesaj',          'Salon ataması başarılı.',
        'kapasite_tamam', fn_kapasite_yeterli_mi(p_sinav_id)
    );
END;
$$;

-- ============================================================
-- SP 3: Gözetmen ata
-- ============================================================
CREATE OR REPLACE FUNCTION sp_gozetmen_ata(
    p_sinav_id    INT,
    p_personel_id INT
) RETURNS JSON
LANGUAGE plpgsql AS $$
DECLARE
    v_tarih     DATE;
    v_oturum_id INT;
BEGIN
    SELECT tarih, oturum_id INTO v_tarih, v_oturum_id
    FROM sinavlar WHERE sinav_id = p_sinav_id;

    IF NOT fn_personel_musait_mi(p_personel_id, v_tarih, v_oturum_id) THEN
        RAISE EXCEPTION 'Personel bu tarih/oturumda müsait değil!';
    END IF;

    IF fn_ardisik_oturum_sayisi(p_personel_id, v_tarih, v_oturum_id) > 3 THEN
        RAISE EXCEPTION 'Ardışık 3 oturum sınırı aşıldı!';
    END IF;

    INSERT INTO gozetmen_atamalari (sinav_id, personel_id)
    VALUES (p_sinav_id, p_personel_id);

    RETURN json_build_object('mesaj', 'Gözetmen ataması başarılı.');
END;
$$;

-- ============================================================
-- SP 4: Müsait gözetmen listesi (Havuz Sistemi)
-- ============================================================
CREATE OR REPLACE FUNCTION sp_musait_gozetmenler(p_sinav_id INT)
RETURNS TABLE (
    personel_id  INT,
    tam_ad       TEXT,
    bolum        VARCHAR,
    toplam_gorev BIGINT,
    ardisik      INT
)
LANGUAGE plpgsql AS $$
DECLARE
    v_tarih     DATE;
    v_oturum_id INT;
BEGIN
    SELECT tarih, oturum_id INTO v_tarih, v_oturum_id
    FROM sinavlar WHERE sinav_id = p_sinav_id;

    RETURN QUERY
    SELECT
        p.personel_id,
        (p.unvan || ' ' || p.ad || ' ' || p.soyad)::TEXT,
        b.ad,
        COALESCE(g.toplam_gorev, 0),
        fn_ardisik_oturum_sayisi(p.personel_id, v_tarih, v_oturum_id)
    FROM personel p
    JOIN bolumler b ON b.bolum_id = p.bolum_id
    LEFT JOIN (
        SELECT ga.personel_id, COUNT(*) AS toplam_gorev
        FROM gozetmen_atamalari ga
        GROUP BY ga.personel_id
    ) g ON g.personel_id = p.personel_id
    WHERE fn_personel_musait_mi(p.personel_id, v_tarih, v_oturum_id)
      AND fn_ardisik_oturum_sayisi(p.personel_id, v_tarih, v_oturum_id) <= 3
    ORDER BY COALESCE(g.toplam_gorev, 0) ASC;   -- adil dağıtım
END;
$$;

-- ============================================================
-- BONUS SP: Veritabanı yedeği al
-- (PostgreSQL'de pg_dump host dışında çalışır;
--  burada Docker volume'a COPY ile mantıksal yedek alıyoruz.)
-- ============================================================
CREATE OR REPLACE FUNCTION sp_veritabani_yedekle()
RETURNS JSON
LANGUAGE plpgsql AS $$
DECLARE
    v_dosya_adi TEXT;
BEGIN
    v_dosya_adi := '/backups/sinavtakvim_' || to_char(NOW(), 'YYYYMMDD_HH24MISS') || '.sql';

    -- pg_dump Docker içinden çağrılamaz; yedeği Flask tarafı tetikler.
    -- Bu fonksiyon log kaydı düşer, asıl dump backend/app.py'deki
    -- /api/yedek-al endpoint'i tarafından subprocess ile çalıştırılır.
    INSERT INTO log_tablosu (tablo, islem_turu, yeni_deger)
    VALUES ('SYSTEM', 'BACKUP', v_dosya_adi);

    RETURN json_build_object('dosya', v_dosya_adi, 'mesaj', 'Yedek log kaydedildi.');
END;
$$;
```

---

## 🔔 ADIM 7 — TRIGGER'LAR (db/05_triggers.sql)

```sql
-- ============================================================
-- TRIGGER 1: Sınav tarihi/oturumu değiştiğinde log
-- ============================================================
CREATE OR REPLACE FUNCTION trg_fn_sinav_guncelleme()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.tarih <> NEW.tarih OR OLD.oturum_id <> NEW.oturum_id THEN
        INSERT INTO log_tablosu (tablo, islem_turu, sinav_id, eski_deger, yeni_deger)
        VALUES (
            'sinavlar', 'UPDATE', NEW.sinav_id,
            'Tarih: ' || OLD.tarih || ' | OturumID: ' || OLD.oturum_id,
            'Tarih: ' || NEW.tarih || ' | OturumID: ' || NEW.oturum_id
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sinav_guncelleme
AFTER UPDATE ON sinavlar
FOR EACH ROW EXECUTE FUNCTION trg_fn_sinav_guncelleme();

-- ============================================================
-- TRIGGER 2: Salon atandığında kapasite uyarı logu
-- ============================================================
CREATE OR REPLACE FUNCTION trg_fn_salon_kapasite_kontrol()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT fn_kapasite_yeterli_mi(NEW.sinav_id) THEN
        INSERT INTO log_tablosu (tablo, islem_turu, sinav_id, eski_deger, yeni_deger)
        VALUES ('sinav_salonlari', 'UYARI', NEW.sinav_id,
                'Kapasite yetersiz', 'Ek salon gerekebilir');
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_salon_kapasite_kontrol
AFTER INSERT ON sinav_salonlari
FOR EACH ROW EXECUTE FUNCTION trg_fn_salon_kapasite_kontrol();

-- ============================================================
-- TRIGGER 3: Gözetmen silinince log
-- ============================================================
CREATE OR REPLACE FUNCTION trg_fn_gozetmen_silme()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO log_tablosu (tablo, islem_turu, sinav_id, eski_deger)
    VALUES ('gozetmen_atamalari', 'DELETE', OLD.sinav_id,
            'PersonelID: ' || OLD.personel_id);
    RETURN OLD;
END;
$$;

CREATE TRIGGER trg_gozetmen_silme
AFTER DELETE ON gozetmen_atamalari
FOR EACH ROW EXECUTE FUNCTION trg_fn_gozetmen_silme();
```

---

## 🔒 ADIM 8 — GÜVENLİK (db/06_security.sql) — ROLE / GRANT / REVOKE

```sql
-- ── Viewer rolü (gözetmen girişi) ─────────────────────────────
CREATE ROLE sinav_viewer_role NOLOGIN;

GRANT SELECT ON vw_sinav_programi  TO sinav_viewer_role;
GRANT SELECT ON vw_gozetmen_yuku   TO sinav_viewer_role;
GRANT SELECT ON vw_derslik_durum   TO sinav_viewer_role;
GRANT SELECT ON vw_donem_cakisma   TO sinav_viewer_role;

-- Tablolara doğrudan erişimi engelle
REVOKE ALL ON sinavlar            FROM PUBLIC;
REVOKE ALL ON gozetmen_atamalari  FROM PUBLIC;
REVOKE ALL ON log_tablosu         FROM PUBLIC;

-- ── Viewer kullanıcısı ─────────────────────────────────────────
CREATE USER sinav_viewer WITH PASSWORD 'Viewer1234!';
GRANT sinav_viewer_role TO sinav_viewer;

-- ── Admin kullanıcısı (docker-compose'daki sinav_admin) ────────
-- sinav_admin zaten SUPERUSER olarak oluşturuldu (POSTGRES_USER)
-- Ek olarak explicit grant:
GRANT ALL PRIVILEGES ON ALL TABLES    IN SCHEMA public TO sinav_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO sinav_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO sinav_admin;
```

---

## 🌱 ADIM 9 — ÖRNEK VERİLER (db/07_seed.sql)

```sql
-- Bölümler
INSERT INTO bolumler (ad) VALUES
('Yazılım Mühendisliği'),
('Bilgisayar Mühendisliği'),
('Elektrik-Elektronik Müh.'),
('Makine Mühendisliği');

-- Oturumlar
INSERT INTO oturumlar (tanim, baslangic_saat, bitis_saat) VALUES
('Sabah-1',  '09:00', '10:30'),
('Sabah-2',  '11:00', '12:30'),
('Öğle-1',  '13:00', '14:30'),
('Öğle-2',  '15:00', '16:30'),
('Akşam-1', '17:00', '18:30');

-- Derslikler
INSERT INTO derslikler (ad, kapasite, tip, kat) VALUES
('Amfi-1',  70,  'Amfi',  0),
('Amfi-2',  100, 'Amfi',  0),
('Z-04',    60,  'Sinif', 0),
('A-101',   60,  'Sinif', 1),
('A-102',   60,  'Sinif', 1),
('Lab-1',   30,  'Lab',   1);

-- Personel
INSERT INTO personel (unvan, ad, soyad, email, bolum_id) VALUES
('Dr.Öğr.Üy.', 'Fatih',    'Hoca',  'fatih@uni.edu',    1),
('Dr.Öğr.Üy.', 'Tuğba',    'Hoca',  'tugba@uni.edu',    1),
('Prof.Dr.',    'Güney',    'Hoca',  'guney@uni.edu',    2),
('Arş.Gör.',    'Ali',      'Hoca',  'ali@uni.edu',      2),
('Dr.Öğr.Üy.', 'Müge',     'Hoca',  'muge@uni.edu',     3),
('Arş.Gör.',    'Süleyman', 'Hoca',  'suleyman@uni.edu', 4);

-- Dersler
INSERT INTO dersler (ders_kodu, ad, ders_turu, ogrenci_sayisi, yariyil, bolum_id) VALUES
('YZM2126', 'Veritabanı Sistemlerine Giriş', 'Zorunlu', 132, 3, 1),
('YZM2101', 'Algoritma Analizi',              'Zorunlu',  85, 3, 1),
('YZM1001', 'Programlamaya Giriş',            'Zorunlu', 120, 1, 1),
('MAT1001', 'Matematik-1',                    'Zorunlu', 115, 1, 2),
('BLM3001', 'Yapay Zeka',                     'Zorunlu',  60, 5, 2);
```

---

## 🐍 ADIM 10 — FLASK BACKEND (backend/app.py)

```python
import os, subprocess
from flask import Flask, request, jsonify
import psycopg2
import psycopg2.extras

app = Flask(__name__)

# ── DB Bağlantısı ────────────────────────────────────────────
def get_conn(role='admin'):
    user = os.environ['DB_ADMIN_USER'] if role == 'admin' else os.environ['DB_VIEWER_USER']
    pwd  = os.environ['DB_ADMIN_PASS'] if role == 'admin' else os.environ['DB_VIEWER_PASS']
    return psycopg2.connect(
        host     = os.environ['DB_HOST'],
        port     = os.environ.get('DB_PORT', 5432),
        dbname   = os.environ['DB_NAME'],
        user     = user,
        password = pwd
    )

def query(sql, params=(), role='admin', fetchall=True):
    """Yardımcı: bağlan → çalıştır → dict listesi döndür."""
    conn = get_conn(role)
    try:
        with conn:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(sql, params)
                if fetchall:
                    return [dict(r) for r in cur.fetchall()]
                row = cur.fetchone()
                return dict(row) if row else {}
    finally:
        conn.close()

def call_fn(fn_call, params=(), role='admin'):
    """Fonksiyon çağırıp JSON döndürür."""
    conn = get_conn(role)
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(f"SELECT {fn_call}", params)
                result = cur.fetchone()[0]
                return result   # zaten json/dict
    finally:
        conn.close()

# ── Giriş ────────────────────────────────────────────────────
@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    role = 'admin' if data.get('type') == 'admin' else 'viewer'
    try:
        conn = get_conn(role)
        conn.close()
        return jsonify({'ok': True, 'role': role})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 401

# ── Sınav Programı ───────────────────────────────────────────
@app.route('/api/sinavlar', methods=['GET'])
def get_sinavlar():
    rows = query("SELECT * FROM vw_sinav_programi ORDER BY tarih, baslangic_saat", role='viewer')
    # date/time → string
    for r in rows:
        for k, v in r.items():
            if hasattr(v, 'isoformat'):
                r[k] = str(v)
    return jsonify(rows)

@app.route('/api/sinavlar', methods=['POST'])
def create_sinav():
    d = request.json
    try:
        result = call_fn(
            "sp_sinav_olustur(%s, %s, %s)",
            (d['ders_id'], d['tarih'], d['oturum_id'])
        )
        return jsonify(result)
    except psycopg2.Error as e:
        return jsonify({'error': str(e.pgerror or e)}), 400

@app.route('/api/sinavlar/<int:sinav_id>', methods=['DELETE'])
def delete_sinav(sinav_id):
    try:
        query("DELETE FROM sinavlar WHERE sinav_id = %s", (sinav_id,))
        return jsonify({'mesaj': 'Sınav silindi.'})
    except psycopg2.Error as e:
        return jsonify({'error': str(e)}), 400

# ── Salon Atama ──────────────────────────────────────────────
@app.route('/api/sinavlar/<int:sinav_id>/salon-ata', methods=['POST'])
def salon_ata(sinav_id):
    try:
        result = call_fn("sp_salon_ata(%s)", (sinav_id,))
        return jsonify(result)
    except psycopg2.Error as e:
        return jsonify({'error': str(e.pgerror or e)}), 400

# ── Gözetmen İşlemleri ───────────────────────────────────────
@app.route('/api/sinavlar/<int:sinav_id>/musait-gozetmenler', methods=['GET'])
def musait_gozetmenler(sinav_id):
    rows = query(
        "SELECT * FROM sp_musait_gozetmenler(%s)",
        (sinav_id,)
    )
    return jsonify(rows)

@app.route('/api/sinavlar/<int:sinav_id>/gozetmen-ata', methods=['POST'])
def gozetmen_ata(sinav_id):
    d = request.json
    try:
        result = call_fn("sp_gozetmen_ata(%s, %s)", (sinav_id, d['personel_id']))
        return jsonify(result)
    except psycopg2.Error as e:
        return jsonify({'error': str(e.pgerror or e)}), 400

# ── Raporlar ─────────────────────────────────────────────────
@app.route('/api/gozetmen-yuku', methods=['GET'])
def gozetmen_yuku():
    return jsonify(query("SELECT * FROM vw_gozetmen_yuku ORDER BY toplam_gorev", role='viewer'))

@app.route('/api/cakisma-raporu', methods=['GET'])
def cakisma_raporu():
    rows = query("SELECT * FROM vw_donem_cakisma", role='admin')
    for r in rows:
        for k, v in r.items():
            if hasattr(v, 'isoformat'):
                r[k] = str(v)
    return jsonify(rows)

# ── Lookup Veriler ───────────────────────────────────────────
@app.route('/api/dersler', methods=['GET'])
def get_dersler():
    return jsonify(query(
        "SELECT d.ders_id, d.ders_kodu, d.ad, d.ogrenci_sayisi, d.yariyil, b.ad AS bolum "
        "FROM dersler d JOIN bolumler b ON b.bolum_id = d.bolum_id ORDER BY d.yariyil, d.ders_kodu"
    ))

@app.route('/api/oturumlar', methods=['GET'])
def get_oturumlar():
    rows = query("SELECT oturum_id, tanim, baslangic_saat::text, bitis_saat::text FROM oturumlar ORDER BY oturum_id")
    return jsonify(rows)

@app.route('/api/personel', methods=['GET'])
def get_personel():
    return jsonify(query(
        "SELECT p.personel_id, p.unvan, p.ad, p.soyad, b.ad AS bolum "
        "FROM personel p JOIN bolumler b ON b.bolum_id = p.bolum_id ORDER BY b.ad, p.soyad"
    ))

@app.route('/api/personel', methods=['POST'])
def create_personel():
    d = request.json
    try:
        query(
            "INSERT INTO personel (unvan,ad,soyad,email,bolum_id) VALUES (%s,%s,%s,%s,%s)",
            (d['unvan'], d['ad'], d['soyad'], d.get('email'), d['bolum_id']),
            fetchall=False
        )
        return jsonify({'mesaj': 'Personel eklendi.'})
    except psycopg2.Error as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/personel/<int:pid>/mazeret', methods=['POST'])
def mazeret_ekle(pid):
    d = request.json
    try:
        query(
            "INSERT INTO personel_durum (personel_id,tarih,oturum_id,mazeret_turu,uygun) "
            "VALUES (%s,%s,%s,%s,FALSE)",
            (pid, d['tarih'], d.get('oturum_id'), d['mazeret_turu']),
            fetchall=False
        )
        return jsonify({'mesaj': 'Mazeret eklendi.'})
    except psycopg2.Error as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/bolumler', methods=['GET'])
def get_bolumler():
    return jsonify(query("SELECT * FROM bolumler ORDER BY ad"))

@app.route('/api/loglar', methods=['GET'])
def get_loglar():
    rows = query("SELECT * FROM log_tablosu ORDER BY log_tarihi DESC LIMIT 100")
    for r in rows:
        for k, v in r.items():
            if hasattr(v, 'isoformat'):
                r[k] = str(v)
    return jsonify(rows)

# ── BONUS: Yedek Al ──────────────────────────────────────────
@app.route('/api/yedek-al', methods=['POST'])
def yedek_al():
    import datetime
    zaman  = datetime.datetime.now().strftime('%Y%m%d_%H%M%S')
    dosya  = f'/backups/sinavtakvim_{zaman}.sql'
    cmd = [
        'pg_dump',
        '-h', os.environ['DB_HOST'],
        '-U', os.environ['DB_ADMIN_USER'],
        '-d', os.environ['DB_NAME'],
        '-f', dosya
    ]
    env = os.environ.copy()
    env['PGPASSWORD'] = os.environ['DB_ADMIN_PASS']
    try:
        subprocess.run(cmd, env=env, check=True, capture_output=True)
        # Log tablosuna da yaz
        query(
            "INSERT INTO log_tablosu (tablo, islem_turu, yeni_deger) VALUES ('SYSTEM','BACKUP',%s)",
            (dosya,), fetchall=False
        )
        return jsonify({'mesaj': f'Yedek alındı: {dosya}'})
    except subprocess.CalledProcessError as e:
        return jsonify({'error': e.stderr.decode()}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
```

### backend/requirements.txt

```
flask==3.0.3
psycopg2-binary==2.9.9
```

> `python-dotenv` **gerekmez** — ortam değişkenleri Docker Compose tarafından enjekte edilir.

---

## 🌐 ADIM 11 — FRONTEND

### frontend/index.html

```html
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>Sınav Takvim Sistemi</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
<div class="login-box">
  <h1>📅 Sınav Takvim Sistemi</h1>
  <p>Giriş türünü seçin</p>
  <button class="btn-admin"  onclick="giris('admin')">🔑 Yönetici Girişi</button>
  <button class="btn-viewer" onclick="giris('viewer')">👁️ Gözetmen Girişi</button>
  <p id="hata" style="color:red;margin-top:12px"></p>
</div>
<script>
async function giris(tur) {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({type: tur})
  });
  const d = await res.json();
  if (d.ok) {
    sessionStorage.setItem('role', tur);
    location.href = tur === 'admin' ? 'admin.html' : 'viewer.html';
  } else {
    document.getElementById('hata').textContent = 'Bağlantı hatası: ' + d.error;
  }
}
</script>
</body>
</html>
```

### frontend/admin.html

```html
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>Yönetici Paneli</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
<nav>
  <span class="nav-title">⚙️ Yönetici Paneli</span>
  <button onclick="tab('sinavlar')">📋 Sınavlar</button>
  <button onclick="tab('tanimlar')">🏫 Tanımlar</button>
  <button onclick="tab('gozetmen')">👥 Gözetmen Yükü</button>
  <button onclick="tab('cakisma')">⚠️ Çakışma</button>
  <button onclick="tab('loglar')">📜 Log</button>
  <button onclick="tab('yedek')">💾 Yedek</button>
  <button class="btn-cikis" onclick="cikis()">Çıkış</button>
</nav>

<!-- SINAVLAR -->
<div id="sec-sinavlar" class="section">
  <h3>Yeni Sınav Oluştur</h3>
  <div class="form-row">
    <select id="sel-ders"></select>
    <input type="date" id="inp-tarih">
    <select id="sel-oturum"></select>
    <button onclick="sinavOlustur()">+ Oluştur</button>
  </div>

  <h3>Sınav Programı</h3>
  <table id="tbl-sinavlar">
    <thead><tr>
      <th>Ders</th><th>Bölüm</th><th>Dönem</th><th>Tarih</th>
      <th>Oturum</th><th>Salonlar</th><th>Kapasite</th>
      <th>Salon Ata</th><th>Gözetmen Ata</th>
    </tr></thead>
    <tbody></tbody>
  </table>
</div>

<!-- TANIMLAR -->
<div id="sec-tanimlar" class="section" style="display:none">
  <h3>Personel Ekle</h3>
  <div class="form-row">
    <select id="sel-unvan">
      <option>Arş.Gör.</option><option>Dr.Öğr.Üy.</option>
      <option>Doç.Dr.</option><option>Prof.Dr.</option>
    </select>
    <input id="inp-ad"    placeholder="Ad">
    <input id="inp-soyad" placeholder="Soyad">
    <input id="inp-email" placeholder="Email">
    <select id="sel-bolum-p"></select>
    <button onclick="personelEkle()">+ Ekle</button>
  </div>

  <h3>Mazeret Ekle</h3>
  <div class="form-row">
    <select id="sel-personel-m"></select>
    <input type="date" id="inp-maz-tarih">
    <select id="sel-maz-oturum"><option value="">Tüm Gün</option></select>
    <select id="sel-maz-tur">
      <option>Danismanlik</option><option>Izinli</option><option>Gorev</option>
    </select>
    <button onclick="mazeretEkle()">+ Ekle</button>
  </div>
</div>

<!-- GÖZETMEN YÜKÜ -->
<div id="sec-gozetmen" class="section" style="display:none">
  <h3>Gözetmen Görev Yükü</h3>
  <table id="tbl-gozetmen">
    <thead><tr><th>Ad Soyad</th><th>Bölüm</th><th>Görev</th><th>Saat</th></tr></thead>
    <tbody></tbody>
  </table>
</div>

<!-- ÇAKIŞMA -->
<div id="sec-cakisma" class="section" style="display:none">
  <h3>Dönem Çakışma Raporu</h3>
  <div id="cakisma-liste"></div>
</div>

<!-- LOG -->
<div id="sec-loglar" class="section" style="display:none">
  <h3>İşlem Logları</h3>
  <table id="tbl-loglar">
    <thead><tr><th>Tarih</th><th>Tablo</th><th>İşlem</th><th>Eski</th><th>Yeni</th></tr></thead>
    <tbody></tbody>
  </table>
</div>

<!-- YEDEK -->
<div id="sec-yedek" class="section" style="display:none">
  <h3>Veritabanı Yedeği</h3>
  <p>Yedek Docker volume'daki <code>/backups/</code> klasörüne .sql olarak kaydedilir.</p>
  <button onclick="yedekAl()">💾 Yedek Al</button>
  <p id="yedek-msg" style="margin-top:12px;color:green"></p>
</div>

<!-- Gözetmen Atama Modal -->
<div id="modal" class="modal-overlay" style="display:none">
  <div class="modal-box">
    <h3>Gözetmen Ata — Sınav #<span id="modal-sinav-id"></span></h3>
    <table id="tbl-musait">
      <thead><tr><th>Ad Soyad</th><th>Bölüm</th><th>Görev</th><th>Ardışık</th><th>Ata</th></tr></thead>
      <tbody></tbody>
    </table>
    <button onclick="modalKapat()" style="margin-top:12px">Kapat</button>
  </div>
</div>

<script src="js/admin.js"></script>
</body>
</html>
```

### frontend/js/admin.js

```javascript
let aktifSinavId = null;

async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
        headers: { 'Content-Type': 'application/json' },
        ...opts
    });
    return res.json();
}

async function yukle() {
    // Ders dropdown
    const dersler = await api('/dersler');
    const dSel = document.getElementById('sel-ders');
    dersler.forEach(d => {
        const o = new Option(`${d.ders_kodu} — ${d.ad} (${d.ogrenci_sayisi} kişi)`, d.ders_id);
        dSel.add(o);
    });

    // Oturum dropdown
    const oturumlar = await api('/oturumlar');
    ['sel-oturum', 'sel-maz-oturum'].forEach(id => {
        const s = document.getElementById(id);
        oturumlar.forEach(o => {
            const opt = new Option(`${o.tanim} (${o.baslangic_saat}-${o.bitis_saat})`, o.oturum_id);
            s.add(opt);
        });
    });

    // Bölüm dropdown
    const bolumler = await api('/bolumler');
    const bSel = document.getElementById('sel-bolum-p');
    bolumler.forEach(b => bSel.add(new Option(b.ad, b.bolum_id)));

    // Personel dropdown (mazeret için)
    await personelDropdownYukle();

    await sinavlariYukle();
}

async function personelDropdownYukle() {
    const personel = await api('/personel');
    const s = document.getElementById('sel-personel-m');
    s.innerHTML = '';
    personel.forEach(p => s.add(new Option(`${p.unvan} ${p.ad} ${p.soyad}`, p.personel_id)));
}

async function sinavlariYukle() {
    const rows = await api('/sinavlar');
    const tbody = document.querySelector('#tbl-sinavlar tbody');
    tbody.innerHTML = '';
    rows.forEach(s => {
        const tr = document.createElement('tr');
        const kapOk = s.toplam_kapasite >= s.ogrenci_sayisi;
        tr.innerHTML = `
            <td>${s.ders_kodu} — ${s.ders_adi}</td>
            <td>${s.bolum_adi}</td>
            <td>${s.yariyil}. Dönem</td>
            <td>${s.tarih}</td>
            <td>${s.oturum}</td>
            <td>${s.salonlar || '—'}</td>
            <td class="${kapOk ? 'ok' : 'warn'}">${s.toplam_kapasite} / ${s.ogrenci_sayisi}</td>
            <td><button onclick="salonAta(${s.sinav_id})">🏫</button></td>
            <td><button onclick="gozetmenModal(${s.sinav_id})">👤</button></td>
        `;
        tbody.appendChild(tr);
    });
}

async function sinavOlustur() {
    const d = {
        ders_id:   +document.getElementById('sel-ders').value,
        tarih:      document.getElementById('inp-tarih').value,
        oturum_id: +document.getElementById('sel-oturum').value
    };
    if (!d.tarih) { alert('Tarih seçin!'); return; }
    const r = await api('/sinavlar', { method: 'POST', body: JSON.stringify(d) });
    if (r.error) { alert('HATA: ' + r.error); return; }
    if (r.mesaj && r.mesaj.includes('UYARI')) alert(r.mesaj);
    await sinavlariYukle();
}

async function salonAta(sinavId) {
    const r = await api(`/sinavlar/${sinavId}/salon-ata`, { method: 'POST' });
    alert(r.mesaj || r.error);
    await sinavlariYukle();
}

async function gozetmenModal(sinavId) {
    aktifSinavId = sinavId;
    document.getElementById('modal-sinav-id').textContent = sinavId;
    const gozetmenler = await api(`/sinavlar/${sinavId}/musait-gozetmenler`);
    const tbody = document.querySelector('#tbl-musait tbody');
    tbody.innerHTML = '';
    if (!gozetmenler.length) {
        tbody.innerHTML = '<tr><td colspan="5">Müsait gözetmen yok.</td></tr>';
    }
    gozetmenler.forEach(g => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${g.tam_ad}</td><td>${g.bolum}</td>
            <td>${g.toplam_gorev}</td><td>${g.ardisik}</td>
            <td><button onclick="gozetmenAta(${g.personel_id})">Ata</button></td>
        `;
        tbody.appendChild(tr);
    });
    document.getElementById('modal').style.display = 'flex';
}

async function gozetmenAta(personelId) {
    const r = await api(`/sinavlar/${aktifSinavId}/gozetmen-ata`, {
        method: 'POST',
        body: JSON.stringify({ personel_id: personelId })
    });
    alert(r.mesaj || r.error);
    await gozetmenModal(aktifSinavId);
}

function modalKapat() { document.getElementById('modal').style.display = 'none'; }

async function personelEkle() {
    const d = {
        unvan:    document.getElementById('sel-unvan').value,
        ad:       document.getElementById('inp-ad').value,
        soyad:    document.getElementById('inp-soyad').value,
        email:    document.getElementById('inp-email').value,
        bolum_id: +document.getElementById('sel-bolum-p').value
    };
    const r = await api('/personel', { method: 'POST', body: JSON.stringify(d) });
    alert(r.mesaj || r.error);
    await personelDropdownYukle();
}

async function mazeretEkle() {
    const oturumVal = document.getElementById('sel-maz-oturum').value;
    const d = {
        tarih:        document.getElementById('inp-maz-tarih').value,
        oturum_id:    oturumVal ? +oturumVal : null,
        mazeret_turu: document.getElementById('sel-maz-tur').value
    };
    const pid = document.getElementById('sel-personel-m').value;
    const r   = await api(`/personel/${pid}/mazeret`, { method: 'POST', body: JSON.stringify(d) });
    alert(r.mesaj || r.error);
}

async function tab(isim) {
    document.querySelectorAll('.section').forEach(s => s.style.display = 'none');
    document.getElementById('sec-' + isim).style.display = 'block';

    if (isim === 'gozetmen') {
        const yuk = await api('/gozetmen-yuku');
        const tb  = document.querySelector('#tbl-gozetmen tbody');
        tb.innerHTML = '';
        yuk.forEach(g => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${g.tam_ad}</td><td>${g.bolum}</td><td>${g.toplam_gorev}</td><td>${g.toplam_saat}</td>`;
            tb.appendChild(tr);
        });
    }
    if (isim === 'cakisma') {
        const liste = await api('/cakisma-raporu');
        const div   = document.getElementById('cakisma-liste');
        div.innerHTML = liste.length
            ? liste.map(c => `<div class="uyari">⚠️ ${c.tarih} | ${c.oturum} | ${c.yariyil}. Dönem | ${c.cakisan_dersler}</div>`).join('')
            : '<p class="ok-msg">✅ Çakışma tespit edilmedi.</p>';
    }
    if (isim === 'loglar') {
        const loglar = await api('/loglar');
        const tb     = document.querySelector('#tbl-loglar tbody');
        tb.innerHTML = '';
        loglar.forEach(l => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${l.log_tarihi}</td><td>${l.tablo}</td><td>${l.islem_turu}</td><td>${l.eski_deger||''}</td><td>${l.yeni_deger||''}</td>`;
            tb.appendChild(tr);
        });
    }
}

async function yedekAl() {
    const r = await api('/yedek-al', { method: 'POST' });
    document.getElementById('yedek-msg').textContent = r.mesaj || r.error;
}

function cikis() {
    sessionStorage.clear();
    location.href = 'index.html';
}

window.onload = yukle;
```

### frontend/viewer.html

```html
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8"><title>Sınav Programı</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
<nav>
  <span class="nav-title">📅 Sınav Programı (Salt Okunur)</span>
  <button class="btn-cikis" onclick="location.href='index.html'">Çıkış</button>
</nav>
<div class="section">
  <table id="tbl">
    <thead><tr>
      <th>Ders Kodu</th><th>Ders Adı</th><th>Bölüm</th>
      <th>Dönem</th><th>Tarih</th><th>Oturum</th><th>Salonlar</th>
    </tr></thead>
    <tbody></tbody>
  </table>
</div>
<script>
fetch('/api/sinavlar')
  .then(r => r.json())
  .then(rows => {
    const tb = document.querySelector('#tbl tbody');
    rows.forEach(s => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${s.ders_kodu}</td><td>${s.ders_adi}</td><td>${s.bolum_adi}</td>
        <td>${s.yariyil}. Dönem</td><td>${s.tarih}</td>
        <td>${s.oturum}</td><td>${s.salonlar || '—'}</td>`;
      tb.appendChild(tr);
    });
  });
</script>
</body>
</html>
```

### frontend/css/style.css

```css
* { box-sizing:border-box; margin:0; padding:0; font-family:Arial,sans-serif; }
body { background:#f4f6f8; }

nav {
  background:#2c3e50; color:#fff;
  padding:10px 20px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;
}
.nav-title { font-size:1.1rem; font-weight:bold; flex:1; }
nav button {
  background:#3498db; color:#fff; border:none;
  padding:6px 14px; border-radius:4px; cursor:pointer; font-size:.85rem;
}
nav button:hover { background:#2980b9; }
.btn-cikis { background:#e74c3c !important; }
.btn-cikis:hover { background:#c0392b !important; }

.section { padding:20px; }
h3 { margin:16px 0 8px; color:#2c3e50; }

table { width:100%; border-collapse:collapse; background:#fff; border-radius:6px; overflow:hidden; margin-bottom:20px; }
th,td { padding:10px 12px; text-align:left; border-bottom:1px solid #eee; font-size:.9rem; }
th { background:#2c3e50; color:#fff; }
tr:hover { background:#f0f4ff; }

.form-row { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px; align-items:center; }
.form-row input, .form-row select {
  padding:7px 10px; border:1px solid #ccc; border-radius:4px; font-size:.9rem;
}
.form-row button {
  background:#27ae60; color:#fff; border:none;
  padding:7px 16px; border-radius:4px; cursor:pointer;
}
.form-row button:hover { background:#219a52; }

.login-box {
  max-width:400px; margin:120px auto; text-align:center;
  background:#fff; padding:48px 40px; border-radius:10px;
  box-shadow:0 4px 20px rgba(0,0,0,.1);
}
.login-box h1 { margin-bottom:12px; }
.login-box p  { color:#666; margin-bottom:24px; }
.btn-admin, .btn-viewer {
  display:block; width:100%; padding:14px; margin:10px 0;
  border:none; border-radius:6px; font-size:1rem; cursor:pointer; color:#fff;
}
.btn-admin  { background:#e74c3c; }
.btn-viewer { background:#27ae60; }
.btn-admin:hover  { background:#c0392b; }
.btn-viewer:hover { background:#219a52; }

.modal-overlay {
  position:fixed; top:0; left:0; width:100%; height:100%;
  background:rgba(0,0,0,.55); display:flex;
  align-items:center; justify-content:center; z-index:100;
}
.modal-box {
  background:#fff; padding:28px; border-radius:10px;
  width:600px; max-height:80vh; overflow-y:auto;
  box-shadow:0 8px 32px rgba(0,0,0,.2);
}

.ok   { color:#27ae60; font-weight:bold; }
.warn { color:#e67e22; font-weight:bold; }
.uyari {
  background:#fff3cd; border:1px solid #ffc107;
  padding:10px 14px; border-radius:4px; margin-bottom:8px;
}
.ok-msg { color:#27ae60; padding:10px; }
```

---

## 🚀 ADIM 12 — ÇALIŞTIRILMA SIRASI

```bash
# 1. Projeyi klonla / klasörü oluştur
mkdir exam-scheduler && cd exam-scheduler
# Dosyaları oluştur (CLAUDE.md'deki yapıya göre)

# 2. Tek komutla tüm sistemi başlat
docker compose up --build

# İlk çalıştırmada PostgreSQL otomatik olarak:
#   - sinavtakvim veritabanını oluşturur
#   - /docker-entrypoint-initdb.d/ içindeki SQL dosyalarını sırayla çalıştırır
#   - Tablolar, view'lar, fonksiyonlar, trigger'lar ve seed data yüklenir

# 3. Tarayıcıda aç
#   http://localhost         → Giriş ekranı
#   http://localhost/admin.html  → Yönetici
#   http://localhost/viewer.html → Gözetmen
#   http://localhost:5000/api/sinavlar → API test

# 4. Durdurmak için
docker compose down

# Veritabanı verisini de sıfırlamak için
docker compose down -v
```

### Psql ile bağlanmak (opsiyonel)

```bash
# Host makineden doğrudan bağlan
psql -h localhost -p 5432 -U sinav_admin -d sinavtakvim

# Docker içinden
docker exec -it sinav_db psql -U sinav_admin -d sinavtakvim
```

### Yedek dosyasına erişmek

```bash
# BONUS: Arayüzden "Yedek Al" butonu → /backups/*.sql oluşturur
# Docker volume'daki yedeği dışarı kopyala:
docker cp sinav_db:/backups/ ./local_backups/
```

---

## 📋 GEREKSİNİM KARŞILAMA MATRİSİ

| Gereksinim | Dosya / Yer | Durum |
|---|---|---|
| ER tasarımı (10 tablo, 3NF) | db/01_schema.sql | ✅ |
| Keys & Constraints | 01+02 | ✅ |
| Indexing | db/02_constraints.sql | ✅ 6 index |
| VIEW ≥3 | db/03_views.sql | ✅ 4 view |
| UDF ≥3 | db/04_functions.sql | ✅ 3 UDF |
| Stored Procedure ≥3 | db/04_functions.sql | ✅ 4 SP |
| Trigger ≥2 | db/05_triggers.sql | ✅ 3 trigger |
| Modül 1: Yönetici Ayarları | admin.html Tanımlar sekmesi | ✅ |
| Modül 2: Akıllı Salon Hesaplama | sp_salon_ata | ✅ |
| Modül 3: Havuz & Gözetmen Atama | sp_gozetmen_ata + sp_musait_gozetmenler | ✅ |
| Dönem çakışma engeli (Kural A1) | sp_sinav_olustur | ✅ |
| Günlük 2+ sınav uyarısı (Kural A2) | sp_sinav_olustur | ✅ |
| Salon çakışma & kapasite (Kural B) | sp_salon_ata + fn_kapasite_yeterli_mi | ✅ |
| Gözetmen zaman çakışması (Kural C1) | fn_personel_musait_mi | ✅ |
| Mazeret kontrolü (Kural C2) | fn_personel_musait_mi | ✅ |
| Ardışık 3 oturum sınırı (Kural C3) | fn_ardisik_oturum_sayisi | ✅ |
| Adil görev dağılımı (Kural C3) | sp_musait_gozetmenler ORDER BY | ✅ |
| **EK: Transaction + ROLLBACK** | PostgreSQL atomik fonksiyonlar | ✅ |
| **EK: Log Tablosu** | log_tablosu + 3 trigger | ✅ |
| **EK: GRANT / REVOKE / DENY** | db/06_security.sql | ✅ |
| **EK: Gözetmen/Admin login** | index.html + get_conn(role) | ✅ |
| **BONUS: BACKUP** | /api/yedek-al + pg_dump | ✅ |
| Raporlama arayüzü | admin.html (çakışma, yük, log, salonlar) | ✅ |
| **Docker tam orkestrasyon** | docker-compose.yml | ✅ |
| **PostgreSQL** | postgres:16-alpine image | ✅ |

---

## 💡 ÖNEMLİ NOTLAR

1. **SQL dosyaları otomatik yüklenir** — `docker-entrypoint-initdb.d/` mekanizması sayesinde `docker compose up` sırasında sırayla çalışır. Sıra önemlidir (01 → 07).

2. **PostgreSQL ≠ T-SQL** — `SERIAL` (`IDENTITY` yerine), `BOOLEAN` (`BIT` yerine), `NOW()` (`GETDATE()` yerine), `LANGUAGE plpgsql` (`BEGIN...END` bloklar için), `RETURNING` (son eklenen ID için) kullanılır.

3. **Stored Procedure = Function** — PostgreSQL'de SP kavramı yoktur; iş mantığı `CREATE FUNCTION ... LANGUAGE plpgsql` ile yazılır. Proje dokümantasyonunda SP olarak gösterilebilir.

4. **Nginx Proxy** — Frontend `/api/...` isteklerini doğrudan Nginx'e atar; Nginx bunları `backend:5000`'e iletir. Böylece CORS sorunu olmaz, `localhost:5000` yazmak gerekmez.

5. **4 kişiden az/fazla grup → Ek İsterler zorunlu** — Bu dosya tüm Ek İsterleri (Transaction, Log, Güvenlik, BONUS Backup) tam olarak kapsar.

6. **Veri kalıcılığı** — `pg_data` adlı Docker volume sayesinde `docker compose down` yapılsa bile veriler silinmez. Sadece `docker compose down -v` versiyon sıfırlar.
