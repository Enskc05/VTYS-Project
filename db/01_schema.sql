-- Encoding garantisi
SET client_encoding = 'UTF8';

-- Şifre hash'leme için (bcrypt -> crypt() / gen_salt())
CREATE EXTENSION IF NOT EXISTS pgcrypto;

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
    oturum_id      SERIAL PRIMARY KEY,
    tanim          VARCHAR(50) NOT NULL,
    baslangic_saat TIME        NOT NULL,
    bitis_saat     TIME        NOT NULL,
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
    durum_id     SERIAL PRIMARY KEY,
    personel_id  INT         NOT NULL REFERENCES personel(personel_id),
    tarih        DATE        NOT NULL,
    oturum_id    INT         NULL     REFERENCES oturumlar(oturum_id),
    mazeret_turu VARCHAR(50) NOT NULL
                    CHECK (mazeret_turu IN ('Danismanlik','Izinli','Gorev')),
    uygun        BOOLEAN     NOT NULL DEFAULT FALSE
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

-- ============================================================
-- 11. KULLANICILAR  (Uygulama girişi — kullanıcı adı / şifre)
-- ============================================================
CREATE TABLE kullanicilar (
    kullanici_id  SERIAL PRIMARY KEY,
    kullanici_adi VARCHAR(50)  NOT NULL UNIQUE,
    sifre_hash    TEXT         NOT NULL,           -- bcrypt hash (pgcrypto)
    rol           VARCHAR(20)  NOT NULL DEFAULT 'admin'
                      CHECK (rol IN ('admin','viewer')),
    aktif         BOOLEAN      NOT NULL DEFAULT TRUE,
    olusturma     TIMESTAMP    NOT NULL DEFAULT NOW()
);
