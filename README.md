# AquaSun – Solar Tracker & Monitor Energi

AquaSun adalah alat yang **memutar panel surya mengikuti arah cahaya** dan
**mengukur listrik yang dihasilkan panel**. Datanya bisa dipantau dari
**dashboard web** lewat laptop atau HP.

```
 2 sensor cahaya (LDR) ─► ESP32 ─► servo (memutar panel)
 Panel surya ─► INA226 ─► ESP32 ─► Wi-Fi ─► Server (backend) ─► Dashboard di browser
```

Cara kerjanya singkat:

1. **ESP32** membaca dua sensor cahaya. Panel diputar dengan servo ke arah sensor yang lebih terang.
2. Sensor **INA226** mengukur tegangan (V), arus (A), dan daya (W) dari panel.
3. ESP32 mengirim data lewat Wi-Fi ke **backend** (program Python di laptop/PC/Raspberry Pi).
4. Backend menyimpan data dan menampilkan **dashboard**: angka live, grafik,
   statistik energi, riwayat + ekspor CSV, dan pengaturan perangkat.

> Tracking panel tetap jalan walaupun Wi-Fi atau server mati.

---

## Daftar isi

1. [Yang perlu disiapkan](#1-yang-perlu-disiapkan)
2. [Merangkai hardware](#2-merangkai-hardware)
3. [Mengatur konfigurasi firmware](#3-mengatur-konfigurasi-firmware)
4. [Build & upload firmware ke ESP32](#4-build--upload-firmware-ke-esp32)
5. [Menjalankan server & dashboard](#5-menjalankan-server--dashboard)
6. [Menghubungkan ESP32 ke Wi-Fi](#6-menghubungkan-esp32-ke-wi-fi)
7. [Mengakses dashboard](#7-mengakses-dashboard)
8. [Kalibrasi arah tracking](#8-kalibrasi-arah-tracking)
9. [Masalah yang sering terjadi](#9-masalah-yang-sering-terjadi)
10. [Struktur folder & dokumen lanjutan](#10-struktur-folder--dokumen-lanjutan)

---

## 1. Yang perlu disiapkan

### Hardware

| Komponen | Jumlah | Keterangan |
|---|---|---|
| ESP32 DevKit V1 | 1 | Otak alat |
| Modul sensor cahaya LDR (yang punya pin AO) | 2 | Mendeteksi arah cahaya |
| Servo SG90 / MG90S | 1 | Memutar panel |
| Modul INA226 | 1 | Mengukur tegangan & arus panel |
| Panel surya | 1 | |
| Power supply 5 V terpisah untuk servo | 1 | **Jangan** ambil daya servo dari pin 3V3 ESP32 |
| Kapasitor 470–1000 µF | 1 | Dipasang di 5 V servo, meredam lonjakan arus |
| Kabel USB data (bukan kabel charge saja) | 1 | Untuk upload firmware |

### Software (di laptop/PC)

| Software | Untuk apa | Cara cek sudah terpasang |
|---|---|---|
| [VS Code](https://code.visualstudio.com/) + ekstensi **PlatformIO IDE** | Build & upload firmware | Ikon semut (PlatformIO) muncul di sidebar VS Code |
| [Python](https://www.python.org/downloads/) **3.10 atau lebih baru** | Menjalankan backend | `python3 --version` (Windows: `python --version`) |
| [Node.js](https://nodejs.org/) **22 LTS atau lebih baru** | Membangun dashboard | `node --version` |

> **Windows:** saat memasang Python, centang **"Add Python to PATH"**.
> Bila ESP32 tidak terdeteksi, pasang driver USB **CP210x** atau **CH340**
> (lihat tulisan pada chip USB di board).

---

## 2. Merangkai hardware

Ringkasan sambungan ke ESP32:

| Komponen | Pin komponen | Sambung ke ESP32 |
|---|---|---|
| LDR 1 | AO | **GPIO34** |
| LDR 2 | AO | **GPIO35** |
| LDR 1 & 2 | VCC / GND | **3V3** / GND |
| INA226 | SDA / SCL | **GPIO21** / **GPIO22** |
| INA226 | VCC / GND | **3V3** / GND |
| Servo | Sinyal (oranye) | **GPIO18** |
| Servo | V+ (merah) | **5 V dari power supply terpisah** |
| Servo | GND (coklat) | GND power supply **dan** GND ESP32 (ground harus disatukan) |

Pemasangan INA226 pada panel (mengukur keluaran panel):

```
Panel (+) ──► INA226 IN+ ──[shunt]── IN- ──► Charger (+)
Panel (−) ───────────── GND bersama ───────► Charger (−) / GND ESP32
```

Gambar dan penjelasan lengkap: **[docs/wiring_diagram.md](docs/wiring_diagram.md)**.

---

## 3. Mengatur konfigurasi firmware

Buka file **`include/config.h`** lalu ubah bagian berikut:

| Pengaturan | Nilai awal | Ubah menjadi |
|---|---|---|
| `DEVICE_KEY` | `"change-me-device-key"` | Kata sandi bebas, misalnya `"aquasun-rahasia-123"`. **Catat**, nanti dipakai lagi di server. |
| `DEFAULT_BACKEND_URL` | `"http://192.168.1.100:8000"` | Alamat IP laptop/PC yang menjalankan server (cara cari IP ada di [langkah 7](#cara-mencari-ip-server)). Bisa juga diisi nanti lewat portal Wi-Fi. |
| `WIFI_PORTAL_PASSWORD` | `"aquasun123"` | Kata sandi hotspot setup milikmu sendiri (minimal 8 karakter). |
| `INA226_SHUNT_OHM` | `0.100f` | Lihat tulisan resistor besar di modul INA226: **R100** → `0.100f`, **R010** → `0.010f`. |
| `INA226_MAX_CURRENT_A` | `0.80f` | Untuk R100 maksimal `0.80f`. Untuk R010 bisa sampai `8.0f`. Harus ≥ arus maksimum panel. |

> Pengaturan lain (sudut servo, sensitivitas LDR, interval kirim data) **tidak perlu**
> diubah di sini — bisa diatur dari dashboard tanpa upload ulang.

---

## 4. Build & upload firmware ke ESP32

**Build** = menerjemahkan kode menjadi program untuk ESP32.
**Upload** = mengirim program itu ke ESP32 lewat kabel USB.

### Cara A — lewat VS Code (paling mudah)

1. Buka VS Code → **File → Open Folder** → pilih folder `AquaSun`.
   Tunggu PlatformIO selesai menyiapkan project (pertama kali bisa beberapa menit,
   library akan diunduh otomatis).
2. Sambungkan ESP32 ke laptop dengan kabel USB.
3. Lihat **status bar** di bagian bawah VS Code:

   | Tombol | Fungsi |
   |---|---|
   | ✓ (centang) | **Build** |
   | → (panah kanan) | **Upload** ke ESP32 |
   | 🔌 (colokan) | **Serial Monitor** — melihat pesan dari ESP32 |

4. Klik **✓ Build**. Berhasil jika muncul `[SUCCESS]` di terminal.
5. Klik **→ Upload**. Berhasil jika muncul `[SUCCESS]`.
   Bila macet di `Connecting........`, **tekan dan tahan tombol BOOT** di board
   sampai upload mulai berjalan.
6. Klik **🔌 Serial Monitor** untuk melihat ESP32 bekerja.

### Cara B — lewat terminal

Jalankan dari folder `AquaSun`:

```bash
pio run                   # build
pio run -t upload         # upload ke ESP32
pio device monitor        # serial monitor (keluar: Ctrl+C)
```

> Jika perintah `pio` tidak ditemukan, pakai terminal bawaan PlatformIO di VS Code
> (ikon semut → **Miscellaneous → New Terminal**), atau di Linux/macOS pakai
> `~/.platformio/penv/bin/pio`.

### Tanda firmware berjalan normal

Di Serial Monitor (115200 baud) akan muncul kira-kira:

```
AquaSun 1.0.0 (aquasun_001)
[INA226] ok: shunt=0.1000 ohm, Imax=0.800 A, LSB=0.024 mA
[WiFi] setup portal 'AquaSun-Setup' started (192.168.4.1)
ldr1:2310,ldr2:2105,diff:205,angle:91,dir:toward_ldr1,V:12.310,mA:410.0,W:5.047,Wh:0.0012
```

Baris terakhir muncul setiap detik: nilai sensor cahaya, sudut servo, dan listrik panel.
Jika tertulis `[INA226] not found on I2C`, periksa kabel SDA/SCL dan VCC INA226.

---

## 5. Menjalankan server & dashboard

Server (backend) adalah program yang **menerima data dari ESP32** dan
**menampilkan dashboard**. Jalankan di laptop/PC/Raspberry Pi yang
**terhubung ke Wi-Fi yang sama** dengan ESP32.

### Langkah pertama kali (sekali saja)

**Linux / macOS:**

```bash
# 1. Bangun dashboard
cd frontend
npm install
npm run build

# 2. Siapkan backend
cd ../backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

**Windows (PowerShell):**

```powershell
# 1. Bangun dashboard
cd frontend
npm install
npm run build

# 2. Siapkan backend
cd ..\backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
```

### Menyalakan server (setiap kali mau dipakai)

Ganti `aquasun-rahasia-123` dengan `DEVICE_KEY` yang kamu isi di `config.h`,
dan `admin-ku` dengan kata sandi admin pilihanmu (dipakai untuk menyimpan pengaturan
dari dashboard).

**Linux / macOS:**

```bash
cd backend
AQUASUN_DEVICE_KEY=aquasun-rahasia-123 AQUASUN_ADMIN_TOKEN=admin-ku .venv/bin/python main.py
```

**Windows (PowerShell):**

```powershell
cd backend
$env:AQUASUN_DEVICE_KEY="aquasun-rahasia-123"
$env:AQUASUN_ADMIN_TOKEN="admin-ku"
.venv\Scripts\python main.py
```

Server siap jika muncul:

```
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
```

Biarkan terminal ini tetap terbuka. Untuk mematikan server tekan **Ctrl+C**.

> **Penting:** `AQUASUN_DEVICE_KEY` harus **sama persis** dengan `DEVICE_KEY` di
> `include/config.h`. Jika berbeda, data dari ESP32 akan ditolak.

Pengaturan server lain (opsional):

| Variabel | Nilai awal | Fungsi |
|---|---|---|
| `AQUASUN_PORT` | `8000` | Port server |
| `AQUASUN_DB` | `aquasun.db` | Lokasi file database |
| `AQUASUN_DEVICE_ID` | `aquasun_001` | ID perangkat yang ditampilkan (sama dengan `DEVICE_ID` di `config.h`) |

---

## 6. Menghubungkan ESP32 ke Wi-Fi

Dilakukan sekali saja; ESP32 akan mengingat jaringan Wi-Fi-nya.

1. Nyalakan ESP32. Karena belum kenal Wi-Fi mana pun, ESP32 membuat hotspot
   bernama **`AquaSun-Setup`**.
2. Dari HP/laptop, sambungkan ke Wi-Fi **`AquaSun-Setup`**
   (kata sandi = `WIFI_PORTAL_PASSWORD` di `config.h`).
3. Halaman pengaturan biasanya terbuka otomatis. Jika tidak, buka browser ke
   **`http://192.168.4.1`**.
4. Pilih **Configure WiFi**, lalu:
   - pilih nama Wi-Fi rumah/kantor dan isi kata sandinya,
   - isi **Backend URL** dengan `http://<IP-server>:8000`, misalnya `http://192.168.1.10:8000`,
   - klik **Save**.
5. ESP32 akan tersambung. LED biru di board **menyala** = Wi-Fi terhubung.

> Jika Wi-Fi yang tersimpan hilang selama 3 menit (misalnya ganti router),
> hotspot `AquaSun-Setup` akan muncul lagi otomatis.

---

## 7. Mengakses dashboard

Setelah server berjalan, buka browser (Chrome, Firefox, Edge, Safari):

| Dari mana | Alamat |
|---|---|
| Laptop/PC yang menjalankan server | **http://localhost:8000** |
| HP atau komputer lain di Wi-Fi yang sama | **http://\<IP-server\>:8000**, contoh `http://192.168.1.10:8000` |

### Cara mencari IP server

| Sistem | Perintah | Yang dicari |
|---|---|---|
| Linux | `ip addr` | angka setelah `inet`, misalnya `192.168.1.10` (abaikan `127.0.0.1`) |
| macOS | `ipconfig getifaddr en0` | langsung tampil |
| Windows | `ipconfig` | baris **IPv4 Address** |

> Tidak bisa dibuka dari HP? Pastikan HP di Wi-Fi yang sama, dan izinkan
> **port 8000** di firewall laptop (Windows akan menanyakan izin saat server
> pertama kali dijalankan — pilih **Allow**).
> Agar IP server tidak berubah-ubah, atur **IP tetap / DHCP reservation** di router.

### Isi dashboard

| Halaman | Isinya |
|---|---|
| **Dashboard** | Tegangan, arus, daya, energi hari ini; status ESP32/Wi-Fi/INA226; posisi panel & sensor cahaya; grafik (1 jam – 7 hari); statistik energi harian/mingguan/bulanan |
| **History & Export** | Tabel riwayat pengukuran dengan filter tanggal, dan tombol **Export CSV** (bisa dibuka di Excel) |
| **Device Settings** | Mengubah sudut servo, sensitivitas LDR, interval kirim data, dll. Klik **Save to device** (perlu admin token); ESP32 menerapkannya pada pengiriman data berikutnya |

Pojok kanan atas menunjukkan status: **Live** (dashboard tersambung ke server)
dan **ESP32 Online/Offline**. Nilai `—` berarti belum ada data atau sensor tidak terbaca.

> **Bonus:** status ESP32 juga bisa dilihat langsung tanpa server di
> `http://<IP-ESP32>:8080/status` (IP ESP32 tampil di Serial Monitor).

---

## 8. Kalibrasi arah tracking

Buka **Device Settings** di dashboard, lalu uji dengan senter:

1. Sinari **LDR 1** saja. Di dashboard, bar **LDR 1** harus naik.
   Jika justru turun → nyalakan **LDR polarity inverted** (atau matikan jika sudah menyala).
2. Panel harus berputar **ke arah** sensor yang disinari.
   Jika menjauh → nyalakan **Servo direction reversed**.
3. Panel bergerak bolak-balik terus saat cahaya rata? Naikkan **LDR tolerance**.
4. Atur **Servo minimum/maximum angle** agar panel tidak menabrak rangka.

Klik **Save to device** setelah setiap perubahan.

---

## 9. Masalah yang sering terjadi

| Masalah | Penyebab & solusi |
|---|---|
| Upload gagal, port tidak ditemukan | Kabel USB hanya untuk charge → ganti kabel data. Windows: pasang driver CP210x/CH340. Linux: tambahkan user ke grup port serial (`sudo usermod -aG uucp $USER` di Arch, `dialout` di Ubuntu/Debian), lalu logout-login. |
| Upload macet di `Connecting....` | Tahan tombol **BOOT** di ESP32 saat upload dimulai. |
| Dashboard: "No telemetry received yet" | ESP32 belum tersambung Wi-Fi, **Backend URL** salah, atau `DEVICE_KEY` beda dengan `AQUASUN_DEVICE_KEY`. Cek Serial Monitor: `[NET] POST failed: 401` = key beda; angka negatif = server tidak terjangkau (cek IP & firewall). |
| ESP32 Offline padahal sebelumnya Online | ESP32 mati / Wi-Fi putus / server berganti IP. Angka di dashboard adalah data terakhir. |
| Tegangan/arus tampil `—` | INA226 tidak terbaca → periksa kabel SDA, SCL, VCC, GND. |
| Arus mentok di ±0,8 A | Shunt R100 sudah batas maksimal → ganti shunt R010 dan ubah `config.h`. |
| Servo bergetar / ESP32 restart sendiri | Servo diberi daya dari ESP32 → pakai 5 V terpisah + kapasitor, dan satukan GND. |
| Simpan pengaturan: "Admin token is wrong" | Isi admin token sama dengan `AQUASUN_ADMIN_TOKEN` saat menyalakan server. |
| `npm` / `python` tidak dikenal | Software belum terpasang atau belum masuk PATH → pasang ulang (lihat [bagian 1](#1-yang-perlu-disiapkan)), lalu buka terminal baru. |

Panduan pengujian lebih lengkap: **[docs/testing.md](docs/testing.md)**.

---

## 10. Struktur folder & dokumen lanjutan

```
AquaSun/
├── platformio.ini        Pengaturan build PlatformIO (board, library)
├── include/config.h      Konfigurasi firmware (pin, INA226, key, Wi-Fi)
├── src/                  Kode firmware ESP32
├── backend/              Server Python (FastAPI) + database SQLite
├── frontend/             Kode dashboard (React)
├── database/schema.sql   Struktur database (dibuat otomatis)
└── docs/                 Dokumentasi lanjutan
```

| Dokumen | Isi |
|---|---|
| [docs/wiring_diagram.md](docs/wiring_diagram.md) | Diagram & detail rangkaian |
| [docs/setup_guide.md](docs/setup_guide.md) | Setup lengkap, termasuk menjalankan server sebagai service Linux |
| [docs/testing.md](docs/testing.md) | Pengujian dan troubleshooting |
| [docs/system_architecture.md](docs/system_architecture.md) | Arsitektur & alur data |

### Untuk pengembang

- **Mode pengembangan dashboard** (tampilan langsung berubah saat kode diedit):
  jalankan server seperti biasa, lalu di terminal lain `cd frontend && npm run dev`,
  buka **http://localhost:5173**.
  Setelah selesai mengedit, jalankan `npm run build` agar perubahan muncul di port 8000.
- **Tes backend:** `cd backend && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m pytest`

### Ringkasan API

| Method | Path | Fungsi |
|---|---|---|
| POST | `/api/telemetry` | ESP32 mengirim data (header `X-Device-Key`); balasan berisi config |
| GET | `/api/latest` | Data terbaru & status online |
| GET | `/api/series?range=1h\|6h\|24h\|7d` | Data grafik |
| GET | `/api/stats` | Statistik energi |
| GET | `/api/history?start&end&page&page_size` | Riwayat (per halaman) |
| GET | `/api/history.csv?start&end` | Ekspor CSV |
| GET/PUT | `/api/config` | Pengaturan perangkat (PUT perlu header `X-Admin-Token`) |
| WS | `/ws` | Data live ke dashboard |
| GET | ESP32 `:8080/status` | Status lokal ESP32 |
