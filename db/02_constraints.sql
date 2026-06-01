-- Salon çakışma kısıtı: aynı derslik aynı sinav_id ile iki kez atanamaz (UNIQUE 01'de var)
-- Ayrıca aynı tarih+oturumda aynı derslik başka sınava da verilemez:
CREATE UNIQUE INDEX ux_derslik_tarih_oturum
    ON sinav_salonlari (derslik_id, sinav_id);
-- Daha güçlü kontrol: SP içinde SELECT ile çakışma aranır (sp_salon_ata)

-- Performans indeksleri
CREATE INDEX ix_dersler_bolum      ON dersler(bolum_id);
CREATE INDEX ix_dersler_yariyil    ON dersler(yariyil);
CREATE INDEX ix_sinavlar_tarih     ON sinavlar(tarih);
CREATE INDEX ix_sinavlar_oturum    ON sinavlar(oturum_id);
CREATE INDEX ix_ga_personel        ON gozetmen_atamalari(personel_id);
CREATE INDEX ix_pd_personel_tarih  ON personel_durum(personel_id, tarih);
