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
