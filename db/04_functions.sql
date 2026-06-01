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
-- UDF 4: Kullanıcı doğrulama (kullanıcı adı + şifre -> rol)
--   Şifre bcrypt ile karşılaştırılır. Eşleşme yoksa NULL döner.
-- ============================================================
CREATE OR REPLACE FUNCTION fn_kullanici_dogrula(
    p_kullanici_adi VARCHAR,
    p_sifre         TEXT
) RETURNS VARCHAR
LANGUAGE plpgsql AS $$
DECLARE
    v_rol VARCHAR;
BEGIN
    SELECT rol INTO v_rol
    FROM kullanicilar
    WHERE kullanici_adi = p_kullanici_adi
      AND aktif         = TRUE
      AND sifre_hash    = crypt(p_sifre, sifre_hash);   -- bcrypt doğrulama

    RETURN v_rol;   -- bulunamazsa NULL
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
-- BONUS SP: Veritabanı yedeği al (log kaydı)
-- (PostgreSQL'de pg_dump host dışında çalışır;
--  asıl dump backend/app.py'deki /api/yedek-al endpoint'i tetikler.)
-- ============================================================
CREATE OR REPLACE FUNCTION sp_veritabani_yedekle()
RETURNS JSON
LANGUAGE plpgsql AS $$
DECLARE
    v_dosya_adi TEXT;
BEGIN
    v_dosya_adi := '/backups/sinavtakvim_' || to_char(NOW(), 'YYYYMMDD_HH24MISS') || '.sql';

    INSERT INTO log_tablosu (tablo, islem_turu, yeni_deger)
    VALUES ('SYSTEM', 'BACKUP', v_dosya_adi);

    RETURN json_build_object('dosya', v_dosya_adi, 'mesaj', 'Yedek log kaydedildi.');
END;
$$;
