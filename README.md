# LabPinjam — Tugas 11 IaaS

Prototipe ini memakai HTML, CSS dan JavaScript di frontend serta Python Flask sebagai backend.
Browser berkomunikasi dengan endpoint JSON melalui HTTP pada origin yang sama.
Data unit, akun, dan transaksi berada dalam dictionary proses Python. Perubahan dan sesi
akan hilang setelah proses dimulai ulang. Jalankan satu proses untuk menjaga konsistensi data demo.

## Jalankan lokal

1. Buat virtual environment dengan `python -m venv .venv`.
2. Aktifkan lewat `source .venv/bin/activate` di Linux atau
   `.\.venv\Scripts\Activate.ps1` di PowerShell.
3. Jalankan `python -m pip install -r requirements.txt`, lalu `python app.py`.
4. Buka `http://127.0.0.1:8000`. Daftar memakai NIM contoh, masuk, cari alat, dan coba pinjam.
5. Untuk menguji pengembalian, hentikan server **sebelum memulai skenario demo**,
   tetapkan variabel lingkungan `LABPINJAM_STAFF_PASSWORD` dengan kata sandi sementara
   pilihanmu, lalu mulai lagi. Akun petugas memakai NIM demo `9000000000`.
   Buat akun mahasiswa dan transaksi dalam proses yang sama sebelum mencoba pengembalian.

## Endpoint

| Metode | Path | Fungsi |
| --- | --- | --- |
| GET | /api/health | Periksa status aplikasi |
| GET | /api/session | Ambil sesi aktif |
| POST | /api/register | Daftarkan mahasiswa |
| POST | /api/login | Masuk |
| POST | /api/logout | Keluar |
| GET | /api/alat | Baca katalog dan ketersediaan |
| GET | /api/peminjaman | Lihat riwayat milik pengguna atau semua untuk petugas |
| POST | /api/peminjaman | Buat peminjaman untuk pengguna aktif |
| POST | /api/peminjaman/{id}/kembali | Catat pengembalian sebagai petugas |

Pembuatan, pengubahan, dan penghapusan data master alat belum termasuk tahap ini.

## Cek di Linux EC2

Gunakan Amazon Linux 2023 dan root volume gp3 8 GiB jika diizinkan oleh lab. Catat region
dan ID instance. Sesuaikan tipe instance dengan tipe yang diizinkan dan anggaran yang tersedia.
Pasang Python 3 dan pip sesuai lingkungan. Jalankan aplikasi dari folder proyek, lalu buka terminal
kedua di instance dan jalankan `bash scripts/check_ec2.sh`. Skrip menampilkan hostname,
versi OS, kapasitas filesystem root, dan hasil health check aplikasi. Aplikasi demo bind ke loopback.
Untuk melihat UI dari komputer lokal, gunakan SSH tunnel lokal `ssh -L 8000:127.0.0.1:8000 EC2_USER@EC2_HOST`
jika kebijakan lab mengizinkan. Gunakan identitas dan host instance milikmu.

Ambil bukti EC2 Running dan keluaran skrip setelah pelaksanaan. Setelah menyimpan bukti,
hentikan aplikasi dan terminasi hanya instance yang dibuat untuk tugas ini. Periksa kembali volume
root dan resource terkait yang memang dibuat untuk tugas. Simpan tangkapan layar status akhir.
