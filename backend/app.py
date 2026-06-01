import os, subprocess, secrets
from functools import wraps
from flask import Flask, request, jsonify
import psycopg2
import psycopg2.extras

app = Flask(__name__)

# Basit oturum yönetimi: token -> rol (bellekte; backend yeniden başlayınca sıfırlanır)
ACTIVE_TOKENS = {}


def require_admin(f):
    """Yalnızca geçerli admin token'ı olan isteklere izin verir."""
    @wraps(f)
    def wrapper(*args, **kwargs):
        auth = request.headers.get('Authorization', '')
        token = auth[7:] if auth.startswith('Bearer ') else auth
        if ACTIVE_TOKENS.get(token) != 'admin':
            return jsonify({'error': 'Yetkisiz erişim. Lütfen yönetici girişi yapın.'}), 401
        return f(*args, **kwargs)
    return wrapper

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
                if cur.description:
                    row = cur.fetchone()
                    return dict(row) if row else {}
                return {}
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

def jsonify_dates(rows):
    """date/time/timestamp alanlarını string'e çevirir."""
    for r in rows:
        for k, v in r.items():
            if hasattr(v, 'isoformat'):
                r[k] = str(v)
    return rows

# ── Giriş ────────────────────────────────────────────────────
@app.route('/api/login', methods=['POST'])
def login():
    data = request.json or {}
    tip  = data.get('type')

    # Yönetici girişi: kullanıcı adı + şifre doğrulaması (DB'de bcrypt)
    if tip == 'admin':
        kullanici = (data.get('username') or '').strip()
        sifre     = data.get('password') or ''
        if not kullanici or not sifre:
            return jsonify({'ok': False, 'error': 'Kullanıcı adı ve şifre zorunludur.'}), 400
        try:
            rol = call_fn("fn_kullanici_dogrula(%s, %s)", (kullanici, sifre))
        except psycopg2.Error as e:
            return jsonify({'ok': False, 'error': str(e.pgerror or e)}), 500
        if rol == 'admin':
            token = secrets.token_hex(24)
            ACTIVE_TOKENS[token] = 'admin'
            return jsonify({'ok': True, 'role': 'admin', 'token': token, 'kullanici': kullanici})
        return jsonify({'ok': False, 'error': 'Kullanıcı adı veya şifre hatalı.'}), 401

    # Gözetmen girişi: salt okunur viewer rolü (kimlik bilgisi gerekmez)
    try:
        get_conn('viewer').close()
        token = secrets.token_hex(24)
        ACTIVE_TOKENS[token] = 'viewer'
        return jsonify({'ok': True, 'role': 'viewer', 'token': token})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 401


@app.route('/api/logout', methods=['POST'])
def logout():
    auth = request.headers.get('Authorization', '')
    token = auth[7:] if auth.startswith('Bearer ') else auth
    ACTIVE_TOKENS.pop(token, None)
    return jsonify({'ok': True})

# ── Sınav Programı ───────────────────────────────────────────
@app.route('/api/sinavlar', methods=['GET'])
def get_sinavlar():
    rows = query("SELECT * FROM vw_sinav_programi ORDER BY tarih, baslangic_saat", role='viewer')
    return jsonify(jsonify_dates(rows))

@app.route('/api/sinavlar', methods=['POST'])
@require_admin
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
@require_admin
def delete_sinav(sinav_id):
    try:
        query("DELETE FROM sinavlar WHERE sinav_id = %s", (sinav_id,), fetchall=False)
        return jsonify({'mesaj': 'Sınav silindi.'})
    except psycopg2.Error as e:
        return jsonify({'error': str(e)}), 400

# ── Salon Atama ──────────────────────────────────────────────
@app.route('/api/sinavlar/<int:sinav_id>/salon-ata', methods=['POST'])
@require_admin
def salon_ata(sinav_id):
    try:
        result = call_fn("sp_salon_ata(%s)", (sinav_id,))
        return jsonify(result)
    except psycopg2.Error as e:
        return jsonify({'error': str(e.pgerror or e)}), 400

# ── Gözetmen İşlemleri ───────────────────────────────────────
@app.route('/api/sinavlar/<int:sinav_id>/musait-gozetmenler', methods=['GET'])
@require_admin
def musait_gozetmenler(sinav_id):
    rows = query(
        "SELECT * FROM sp_musait_gozetmenler(%s)",
        (sinav_id,)
    )
    return jsonify(rows)

@app.route('/api/sinavlar/<int:sinav_id>/gozetmen-ata', methods=['POST'])
@require_admin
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
@require_admin
def cakisma_raporu():
    rows = query("SELECT * FROM vw_donem_cakisma", role='admin')
    return jsonify(jsonify_dates(rows))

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
@require_admin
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
@require_admin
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
@require_admin
def get_loglar():
    rows = query("SELECT * FROM log_tablosu ORDER BY log_tarihi DESC LIMIT 100")
    return jsonify(jsonify_dates(rows))

# ── BONUS: Yedek Al ──────────────────────────────────────────
@app.route('/api/yedek-al', methods=['POST'])
@require_admin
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
