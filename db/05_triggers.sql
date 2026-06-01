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
