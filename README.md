# 3SCP Rate Comparison

Preview responsif untuk membandingkan penawaran tujuh carrier pada PC dan HP. Alur datanya adalah **API carrier → JSON → HTML**. Format tampilan mengikuti workbook referensi: Perbandingan, Rincian Biaya, Free Time, dan Catatan.

## Status koneksi

| Carrier | Produk | Status implementasi |
|---|---|---|
| Maersk | SPOT Offers | Belum terhubung |
| ONE | Contract Rate + Point-to-Point Schedule | Konektor awal; menunggu kredensial dan validasi produksi |
| CMA CGM | SpotOn | Belum terhubung |
| Evergreen | GreenX | Belum terhubung |
| Hapag-Lloyd | Offers API | Belum terhubung |
| MSC | myMSC Instant Quote | Belum terhubung |
| OOCL | FreightSmart E-Spot / E-Quote | Belum terhubung |

Tidak ada harga contoh. Harga dan tanggal pada workbook Oktober tidak digunakan. Tanda `—` berarti data belum tersedia, bukan nol.

## Menjalankan secara lokal

Persyaratan: Node.js 22 atau lebih baru.

```powershell
npm test
npm start
```

Buka `http://127.0.0.1:8787`. Server lokal hanya menyajikan file publik yang diizinkan.

## Memperbarui JSON

Permintaan perbandingan berada di `public/data/request.json`. Hasil publik berada di `public/data/rates.json`. Hanya direktori `public/` yang diterbitkan ke GitHub Pages.

```powershell
npm run build
```

Tanpa kredensial ONE, perintah tersebut mempertahankan status `awaiting-credentials` dan tidak menghasilkan harga.

## Konfigurasi ONE

Hak akses akun portal tidak otomatis memberikan hak akses API produksi. Diperlukan aplikasi yang disetujui pada ONE Developer Portal dan produk **Contract Rate** serta **Point-to-Point Schedule**.

Simpan nilai berikut sebagai **GitHub Actions Secrets**, bukan di kode atau JSON:

- `ONE_CLIENT_ID`
- `ONE_CLIENT_SECRET`
- `ONE_API_KEY`
- `ONE_USER_GROUP` (jika diwajibkan oleh kebijakan ONE)

Variabel non-rahasia opsional:

- `ONE_CONTRACT_NUMBER`
- `ONE_NAMED_ACCOUNT`
- `ONE_AMENDMENT`
- `ONE_API_BASE_URL` — hanya jika ONE memberikan endpoint produksi lain; host harus diizinkan oleh konektor.

Workflow `.github/workflows/update-rates.yml` dapat dijalankan manual dan terjadwal. Workflow hanya menulis JSON hasil normalisasi, bukan kredensial atau respons mentah.

## Publikasi dan keamanan

GitHub Pages menyajikan aplikasi statis; Pages tidak menjalankan API atau menyimpan rahasia. Pemanggilan API dilakukan oleh GitHub Actions. Karena situs dan repositori dapat diakses publik, JSON/HTML tidak boleh memuat rahasia, data pribadi, atau informasi kontrak yang tidak boleh dipublikasikan.

Laporan dapat diunduh sebagai HTML. Sebelum mengirim laporan berisi harga kepada klien, periksa referensi, mata uang, basis biaya, inklusi, validitas, sailing, dan izin distribusi dari carrier.

## Batas konektor ONE saat ini

- Contract Rate bukan ONE QUOTE spot dan tidak menjamin space/equipment.
- Klasifikasi kode biaya ke Freight/Origin/Destination perlu divalidasi dengan respons produksi.
- Schedule dicocokkan berdasarkan rute dan ETD; kecocokan dengan setiap opsi kontrak harus diperiksa.
- Arti seluruh `ratingUnit`, `inclusive=C`, dan kode surcharge harus dikonfirmasi sebelum subtotal dianggap final.
- Enam carrier lain hanya memiliki status, bukan konektor atau harga.
