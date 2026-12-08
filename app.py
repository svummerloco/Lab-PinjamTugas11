import os
import re
from datetime import date, timedelta
from secrets import token_hex
from threading import Lock

from flask import Flask, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__, static_folder="frontend")
app.config.update(
    SECRET_KEY=os.environ.get("LABPINJAM_SECRET_KEY") or token_hex(32),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("LABPINJAM_HTTPS") == "1",
    MAX_CONTENT_LENGTH=16 * 1024,
)

units = {
    "A01": {"nama": "Multimeter digital", "lokasi": "Lab Elektronika"},
    "A02": {"nama": "Osiloskop", "lokasi": "Lab Elektronika"},
    "A03": {"nama": "Catu daya DC", "lokasi": "Lab Elektronika"},
    "A04": {"nama": "Pipet mikroliter", "lokasi": "Lab Instrumentasi"},
    "A05": {"nama": "Timbangan digital", "lokasi": "Lab Instrumentasi"},
    "A06": {"nama": "Termometer digital", "lokasi": "Lab Instrumentasi"},
}
accounts = {}
if staff_password := os.environ.get("LABPINJAM_STAFF_PASSWORD"):
    accounts["9000000000"] = {
        "nama": "Petugas lab", "role": "petugas",
        "password": generate_password_hash(staff_password),
    }
loans = {}
lock = Lock()


def error(message, status):
    return jsonify(error=message), status


def public_user(nim, account):
    return {"nim": nim, "nama": account["nama"], "role": account["role"]}


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.before_request
def check_write_request():
    if request.path.startswith("/api/") and request.method == "POST":
        if not request.is_json:
            return error("Kirim data dalam format JSON.", 415)
        if request.headers.get("Sec-Fetch-Site") == "cross-site":
            return error("Permintaan ini tidak diizinkan.", 403)


@app.get("/api/health")
def health():
    return jsonify(status="ok")


@app.route("/api/session", methods=["GET"])
def current_session():
    nim = session.get("nim")
    account = accounts.get(nim)
    return jsonify(user=public_user(nim, account) if account else None)


@app.post("/api/register")
def register():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return error("Data pendaftaran belum valid.", 400)
    name, nim, password = (body.get(k) for k in ("nama", "nim", "password"))
    if not isinstance(name, str) or not 2 <= len(name.strip()) <= 80:
        return error("Masukkan nama 2–80 karakter.", 400)
    if not isinstance(nim, str) or not re.fullmatch(r"[0-9]{8,15}", nim):
        return error("Masukkan NIM yang terdiri dari 8–15 digit.", 400)
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return error("Gunakan kata sandi 8–128 karakter.", 400)
    password_hash = generate_password_hash(password)
    with lock:
        if nim in accounts:
            return error("NIM sudah terdaftar.", 409)
        accounts[nim] = {"nama": name.strip(), "role": "mahasiswa", "password": password_hash}
    return jsonify(status="created"), 201


@app.post("/api/login")
def login():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return error("NIM atau kata sandi belum cocok.", 401)
    nim, password = body.get("nim"), body.get("password")
    account = accounts.get(nim) if isinstance(nim, str) else None
    if not account or not isinstance(password, str) or len(password) > 128 or not check_password_hash(account["password"], password):
        return error("NIM atau kata sandi belum cocok.", 401)
    session.clear()
    session["nim"] = nim
    return jsonify(user=public_user(nim, account))


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(status="ok")


@app.get("/api/alat")
def list_units():
    if session.get("nim") not in accounts:
        return error("Silakan masuk terlebih dahulu.", 401)
    with lock:
        active = {loan["alat"] for loan in loans.values() if not loan["tanggal_kembali"]}
        result = [
            {"id": code, **unit, "status": "Dipinjam" if code in active else "Tersedia"}
            for code, unit in units.items()
        ]
    return jsonify(items=result)


@app.get("/api/peminjaman")
def list_loans():
    nim = session.get("nim")
    account = accounts.get(nim)
    if not account:
        return error("Silakan masuk terlebih dahulu.", 401)
    with lock:
        result = [
            {**loan, "nama_alat": units[loan["alat"]]["nama"],
             "peminjam": accounts[loan["nim"]]["nama"]}
            for loan in loans.values()
            if account["role"] == "petugas" or loan["nim"] == nim
        ]
    return jsonify(items=result[::-1])


@app.post("/api/peminjaman")
def borrow():
    nim = session.get("nim")
    if nim not in accounts:
        return error("Silakan masuk terlebih dahulu.", 401)
    body = request.get_json(silent=True)
    code = body.get("alat") if isinstance(body, dict) else None
    if not isinstance(code, str) or code not in units:
        return error("Pilih alat yang tersedia di katalog.", 400)
    today = date.today()
    with lock:
        if any(loan["alat"] == code and not loan["tanggal_kembali"] for loan in loans.values()):
            return error("Alat sudah dipinjam. Pilih unit lain.", 409)
        loan_id = token_hex(8)
        loan = {
            "id": loan_id, "alat": code, "nim": nim, "tanggal_pinjam": today.isoformat(),
            "jatuh_tempo": (today + timedelta(days=3)).isoformat(), "tanggal_kembali": None,
        }
        loans[loan_id] = loan
    return jsonify(item=loan.copy()), 201


@app.post("/api/peminjaman/<loan_id>/kembali")
def return_unit(loan_id):
    account = accounts.get(session.get("nim"))
    if not account:
        return error("Silakan masuk terlebih dahulu.", 401)
    if account["role"] != "petugas":
        return error("Pengembalian dicatat oleh petugas lab.", 403)
    with lock:
        loan = loans.get(loan_id)
        if not loan:
            return error("Peminjaman tidak ditemukan.", 404)
        if not loan["tanggal_kembali"]:
            loan["tanggal_kembali"] = date.today().isoformat()
        result = loan.copy()
    return jsonify(item=result)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "8000")))
