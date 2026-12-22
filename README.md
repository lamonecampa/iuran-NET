# Iuran NET Microsite

Portal mandiri pembayaran iuran internet bulanan berbasis React + TypeScript + Supabase. Bukti transfer diunggah ke Google Drive melalui Google Apps Script, lalu metadata transaksi disimpan di Supabase. Sistem menghasilkan QR receipt untuk setiap pengajuan.

## Fitur
- Input nomor kavling, tanggal transfer, bulan/tahun pembayaran, dan jumlah total sesuai nota.
- Pencarian riwayat pembayaran berdasarkan nomor kavling atau kode receipt.
- Unggah bukti transfer (JPG, PNG, WEBP, PDF; maksimal 5 MB).
- Upload file ke Google Drive dengan struktur folder otomatis `Iuran NET / YYYY-MM /`.
- Simpan data transaksi ke Supabase dan hasilkan QR code berisi ID transaksi.
- Halaman cek bukti berdasarkan ID transaksi.
- Status awal **Menunggu verifikasi**. QR adalah bukti pengajuan, bukan bukti pembayaran telah tervalidasi.

## 1. Jalankan lokal

```bash
npm install
cp .env.example .env.local
npm run dev
```
Isi variabel Supabase dan URL Google Apps Script di `.env.local`.

## 2. Supabase

Buka SQL Editor dan jalankan `supabase/schema.sql`. Jika tabel `payments` sudah dibuat dari versi sebelumnya, jalankan juga `supabase/migrations/20261222_add_transfer_date.sql`. Pastikan tabel `payments` dan `payment_months` terbentuk. Aktifkan RLS. Kebijakan publik hanya mengizinkan INSERT dan SELECT untuk kebutuhan microsite; data sensitif dibatasi lewat kolom yang dipaparkan aplikasi. Untuk produksi, sebaiknya tambah verifikasi CAPTCHA/rate-limit atau pindahkan proses create ke Edge Function agar nomor kavling dan unggahan tidak bisa dispam.

## 3. Google Drive upload

1. Buat Google Apps Script di akun pengelola Drive.
2. Salin isi `google-apps-script/Code.gs`.
3. Ubah `ROOT_FOLDER_ID` menjadi ID folder Drive induk (folder dibuat khusus untuk arsip iuran).
4. Deploy sebagai **Web app**, Execute as **Me**, akses **Anyone**. Simpan URL deployment pada `VITE_DRIVE_UPLOAD_URL`.
5. Endpoint hanya menerima file dan metadata. Jangan menaruh kredensial Google di frontend. Folder akan dibuat otomatis per bulan.

Catatan: untuk deployment publik nyata, Apps Script endpoint perlu dilindungi token acak yang disimpan sebagai Script Property dan ditambahkan sebagai `UPLOAD_SHARED_SECRET` di konfigurasi server-side. Contoh ini sudah memiliki pemeriksaan secret; jangan deploy sebelum mengganti nilainya.

## 4. Variabel environment

- `VITE_SUPABASE_URL`: Project URL Supabase.
- `VITE_SUPABASE_ANON_KEY`: anon/publishable key (aman untuk frontend dengan RLS benar).
- `VITE_DRIVE_UPLOAD_URL`: URL Web App Apps Script.
- Apps Script property `UPLOAD_SHARED_SECRET`: shared secret kuat yang sama dengan `DRIVE_UPLOAD_SECRET` di environment saat proses upload dipindahkan ke backend/Edge Function. Jangan expose secret di `VITE_*`.

**Penting:** browser tidak boleh memegang Supabase service-role key, Google OAuth token, atau Drive API credential. Untuk produksi, gunakan Supabase Edge Function sebagai proxy upload dan verifikasi secret di server. Implementasi frontend ini memakai endpoint Apps Script publik dengan secret gate sebagai titik integrasi; penyimpanan secret di browser tidak dianjurkan. Lihat `supabase/README-security.md`.

## 5. Deploy

Build: `npm run build`. Deploy folder `dist` ke Vercel, Netlify, atau GitHub Pages (tambahkan SPA fallback). Atur environment variables pada platform hosting.

## Alur pembayaran

Penghuni melakukan transfer sendiri melalui bank/e-wallet/kanal lain, lalu memilih kavling, tanggal transfer, bulan/tahun pembayaran, memasukkan nominal total sesuai nota, dan mengunggah nota. Setelah data tercatat, aplikasi memberi QR dengan ID unik. Admin perlu memeriksa kecocokan mutasi rekening sebelum mengubah status menjadi **Terverifikasi**. Upload nota saja tidak membuktikan dana masuk.
