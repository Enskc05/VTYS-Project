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
('Öğle-1',   '13:00', '14:30'),
('Öğle-2',   '15:00', '16:30'),
('Akşam-1',  '17:00', '18:30');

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
('Prof.Dr.',   'Güney',    'Hoca',  'guney@uni.edu',    2),
('Arş.Gör.',   'Ali',      'Hoca',  'ali@uni.edu',      2),
('Dr.Öğr.Üy.', 'Müge',     'Hoca',  'muge@uni.edu',     3),
('Arş.Gör.',   'Süleyman', 'Hoca',  'suleyman@uni.edu', 4);

-- Uygulama kullanıcıları (şifreler bcrypt ile hash'lenir — pgcrypto)
-- Giriş bilgisi:  kullanıcı adı: admin   |   şifre: Admin1234!
INSERT INTO kullanicilar (kullanici_adi, sifre_hash, rol) VALUES
('admin',  crypt('Admin1234!', gen_salt('bf')), 'admin'),
('mudur',  crypt('Mudur1234!', gen_salt('bf')), 'admin');

-- Dersler
INSERT INTO dersler (ders_kodu, ad, ders_turu, ogrenci_sayisi, yariyil, bolum_id) VALUES
('YZM2126', 'Veritabanı Sistemlerine Giriş', 'Zorunlu', 132, 3, 1),
('YZM2101', 'Algoritma Analizi',              'Zorunlu',  85, 3, 1),
('YZM1001', 'Programlamaya Giriş',            'Zorunlu', 120, 1, 1),
('MAT1001', 'Matematik-1',                    'Zorunlu', 115, 1, 2),
('BLM3001', 'Yapay Zeka',                     'Zorunlu',  60, 5, 2);
