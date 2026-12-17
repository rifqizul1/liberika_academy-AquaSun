# AquaSun – Solar Tracker & Monitor Energi

AquaSun adalah alat yang **memutar panel surya mengikuti arah cahaya** dan
**mengukur listrik yang dihasilkan panel surya dan generator motor DC**
(motor DC yang diputar, misalnya oleh kincir air/angin, sehingga menghasilkan listrik).
Datanya bisa dipantau dari **dashboard web** lewat laptop atau HP.

```
 2 sensor cahaya (LDR) ─► ESP32 ─► servo (memutar panel)
 Panel surya ─┐
              ├─► INA226 ─► ESP32 ─► Wi-Fi ─► Server (backend) ─► Dashboard di browser
 Generator DC ─┘
```

Cara kerjanya singkat:

1. **ESP32** membaca dua sensor cahaya. Panel diputar dengan servo ke arah sensor yang lebih terang.
2. **Satu sensor INA226** mengukur tegangan (V), arus (A), dan daya (W) **gabungan**
   dari panel surya dan generator DC, di jalur pengisian baterai.
   Catatan: karena hanya satu sensor, nilai yang terbaca adalah **total kedua sumber**;
   kontribusi panel dan generator tidak bisa dipisahkan.
3. ESP32 mengirim data lewat Wi-Fi ke **backend** (program Python di laptop/PC/Raspberry Pi).
4. Backend menyimpan data dan menampilkan **dashboard**: angka live, grafik,
   statistik energi, riwayat + ekspor CSV, dan pengaturan perangkat.

> Tracking panel tetap jalan walaupun Wi-Fi atau server mati.

---

## Daftar isi

0. [Dasar: membuka terminal di folder yang benar](#0-dasar-membuka-terminal-di-folder-yang-benar)
1. [Yang perlu disiapkan](#1-yang-perlu-disiapkan)
2. [Merangkai hardware](#2-merangkai-hardware)
3. [Mengatur konfigurasi firmware](#3-mengatur-konfigurasi-firmware)
4. [Build & upload firmware ke ESP32](#4-build--upload-firmware-ke-esp32)
5. [Menjalankan server & dashboard](#5-menjalankan-server--dashboard)
   - [5.1 Persiapan pertama kali](#51-persiapan-pertama-kali-cukup-sekali)
   - [5.2 Mode biasa (port 8000)](#52-mode-biasa--menjalankan-dashboard-untuk-dipakai-1-terminal)
   - [5.3 Mode development `npm run dev` (port 5173)](#53-mode-development--npm-run-dev-saat-mengedit-tampilan-2-terminal)
   - [5.4 Pengaturan server lain](#54-pengaturan-server-lain-opsional)
6. [Menghubungkan ESP32 ke Wi-Fi](#6-menghubungkan-esp32-ke-wi-fi)
7. [Mengakses dashboard](#7-mengakses-dashboard)
8. [Kalibrasi arah tracking](#8-kalibrasi-arah-tracking)
9. [Masalah yang sering terjadi](#9-masalah-yang-sering-terjadi)
- [Kumpulan perintah penting](#kumpulan-perintah-penting)
10. [Struktur folder & dokumen lanjutan](#10-struktur-folder--dokumen-lanjutan)

---

## 0. Dasar: membuka terminal di folder yang benar

Hampir semua langkah di README ini dijalankan lewat **terminal**
(layar hitam tempat mengetik perintah). Hal terpenting: **perintah harus
dijalankan dari folder yang benar**.

**Cara membuka terminal:**

| Cara | Langkah |
|---|---|
| Dari VS Code (disarankan) | Buka folder `AquaSun` di VS Code → menu **Terminal → New Terminal**. Terminal otomatis berada di folder `AquaSun`. |
| Linux | Buka aplikasi **Terminal**, lalu `cd` ke folder project. |
| macOS | Buka **Terminal** (Cmd+Spasi → ketik "Terminal"), lalu `cd` ke folder project. |
| Windows | Buka **PowerShell**, lalu `cd` ke folder project. Atau di File Explorer buka folder `AquaSun` → klik kanan → **Open in Terminal**. |

**Perintah dasar yang akan sering dipakai:**

| Perintah | Arti |
|---|---|
| `cd frontend` | Masuk ke folder `frontend` |
| `cd ..` | Naik satu folder (kembali ke folder induk) |
| `cd ../backend` | Naik satu folder lalu masuk ke `backend` (Windows: `cd ..\backend`) |
| `pwd` (Windows: `Get-Location`) | Menampilkan folder tempat kamu berada sekarang |
| `ls` (Windows: `dir`) | Melihat isi folder |
| **Ctrl + C** | Menghentikan program yang sedang berjalan di terminal |

Contoh: jika project disimpan di `Documents/PlatformIO/Projects/AquaSun`:

```bash
cd ~/Documents/PlatformIO/Projects/AquaSun        # Linux / macOS
cd $HOME\Documents\PlatformIO\Projects\AquaSun    # Windows PowerShell
```

Di README ini, **"folder root"** berarti folder `AquaSun` itu sendiri
(yang berisi `platformio.ini`, `frontend/`, dan `backend/`).

---

## 1. Yang perlu disiapkan

### Hardware

| Komponen | Jumlah | Keterangan |
|---|---|---|
| ESP32 DevKit V1 | 1 | Otak alat |
| Modul sensor cahaya LDR (yang punya pin AO) | 2 | Mendeteksi arah cahaya |
| Servo SG90 / MG90S | 1 | Memutar panel |
| Modul INA226 | 1 | Mengukur tegangan & arus gabungan panel + generator |
| Panel surya | 1 | Sumber energi 1 |
| Motor DC (dipakai sebagai generator) | 1 | Sumber energi 2: menghasilkan listrik saat porosnya diputar |
| Dioda bridge / 4× dioda Schottky 1N5819 | 1 set | Penyearah generator, agar + dan − tidak tertukar saat arah putar berubah |
| Dioda Schottky 1N5819 / SS34 | 2 | Menggabungkan panel & generator tanpa saling mengalirkan arus balik |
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

Pemasangan INA226 — **satu sensor untuk dua sumber**. Panel dan generator
digabung lebih dulu lewat dioda, lalu melewati INA226 sebelum masuk charger/baterai:

```
Panel (+) ───────────────────────────►|── D1 ──┐
                                               ├──► INA226 IN+ ──[shunt]── IN- ──► Charger (+) ──► Baterai (+)
Generator DC ──► dioda bridge (+) ───►|── D2 ──┘
Panel (−) / dioda bridge (−) ──────── GND bersama ───────► Charger (−) / Baterai (−) / GND ESP32
```

- **Dioda bridge** membuat keluaran generator selalu + di kabel yang sama,
  ke arah mana pun porosnya berputar.
- **D1 dan D2** mencegah arus panel masuk ke generator (yang bisa membuat motor
  berputar sendiri) dan sebaliknya.
- Yang terukur: **tegangan jalur input** dan **arus/daya total** dari kedua sumber.
  Listrik yang dipakai ESP32 dan servo tidak ikut terhitung (diambil dari sisi baterai).
- **Batas arus berlaku untuk jumlah keduanya:** arus maksimum panel + arus maksimum
  generator harus ≤ batas shunt (0,8 A untuk shunt R100).
- **Batas tegangan:** putaran generator yang cepat menaikkan tegangan. Pastikan
  tetap di bawah tegangan input maksimum charger (TP4056 ±6 V) dan di bawah 36 V (batas INA226).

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
| `INA226_MAX_CURRENT_A` | `0.80f` | Untuk R100 maksimal `0.80f`. Untuk R010 bisa sampai `8.0f`. Harus ≥ **arus maksimum panel + arus maksimum generator**. |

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

Semua perintah firmware dijalankan dari **folder root** (`AquaSun`, tempat
file `platformio.ini` berada).

```bash
cd ~/Documents/PlatformIO/Projects/AquaSun   # 1. masuk ke folder root project
pio run                                      # 2. build
pio run -t upload                            # 3. upload ke ESP32 (kabel USB tersambung)
pio device monitor                           # 4. buka serial monitor
```

| Perintah | Fungsi | Tanda berhasil |
|---|---|---|
| `pio run` | Build firmware. Pertama kali akan mengunduh platform ESP32 & library (butuh internet, bisa beberapa menit). | `[SUCCESS]` + info pemakaian RAM & Flash |
| `pio run -t upload` | Build (jika perlu) lalu upload ke ESP32 | `Hard resetting via RTS pin...` lalu `[SUCCESS]` |
| `pio device monitor` | Melihat pesan dari ESP32 (115200 baud). Keluar dengan **Ctrl + C**. | Pesan `AquaSun 1.0.0 ...` muncul |
| `pio device list` | Melihat daftar port USB (berguna jika ESP32 tidak terdeteksi) | Muncul `/dev/ttyUSB0` (Linux), `/dev/cu.usbserial-...` (macOS) atau `COM3` (Windows) |
| `pio run -t upload --upload-port COM3` | Upload ke port tertentu bila ada beberapa perangkat | `[SUCCESS]` |
| `pio run -t clean` | Menghapus hasil build lama (jika build bermasalah), lalu jalankan `pio run` lagi | — |

> **Serial monitor dan upload tidak bisa jalan bersamaan.** Tutup serial monitor
> (Ctrl + C) sebelum upload, karena keduanya memakai port USB yang sama.

> Jika perintah `pio` tidak ditemukan, pakai terminal bawaan PlatformIO di VS Code
> (ikon semut → **Miscellaneous → New Terminal**), atau di Linux/macOS pakai
> `~/.platformio/penv/bin/pio` (contoh: `~/.platformio/penv/bin/pio run`).

### Tanda firmware berjalan normal

Di Serial Monitor (115200 baud) akan muncul kira-kira:

```
AquaSun 1.0.0 (aquasun_001)
[INA226] ok: shunt=0.1000 ohm, Imax=0.800 A, LSB=0.024 mA
[WiFi] setup portal 'AquaSun-Setup' started (192.168.4.1)
ldr1:2310,ldr2:2105,diff:205,angle:91,dir:toward_ldr1,V:12.310,mA:410.0,W:5.047,Wh:0.0012
```

Baris terakhir muncul setiap detik: nilai sensor cahaya, sudut servo, dan listrik
gabungan panel + generator (`V`, `mA`, `W`, `Wh`).
Jika tertulis `[INA226] not found on I2C`, periksa kabel SDA/SCL dan VCC INA226.

---

## 5. Menjalankan server & dashboard

Bagian ini terdiri dari dua program:

| Program | Folder | Fungsi |
|---|---|---|
| **Backend** (Python) | `backend/` | Menerima data dari ESP32, menyimpan ke database, dan menyajikan dashboard di port **8000** |
| **Frontend** (dashboard React) | `frontend/` | Tampilan dashboard. Perlu **di-build** dulu (`npm run build`) agar bisa disajikan backend, atau dijalankan langsung dengan `npm run dev` saat mengedit tampilan |

Jalankan di laptop/PC/Raspberry Pi yang **terhubung ke Wi-Fi yang sama**
dengan ESP32.

### 5.1 Persiapan pertama kali (cukup sekali)

**Langkah 1 — siapkan dashboard (folder `frontend`)**

```bash
cd ~/Documents/PlatformIO/Projects/AquaSun   # masuk ke folder root
cd frontend                                  # masuk ke folder frontend
npm install                                  # unduh library dashboard (butuh internet)
npm run build                                # build dashboard
```

| Perintah | Fungsi | Tanda berhasil |
|---|---|---|
| `npm install` | Mengunduh semua library dashboard ke folder `frontend/node_modules`. Cukup sekali (ulangi jika `package.json` berubah). | `added ... packages` dan `found 0 vulnerabilities` |
| `npm run build` | Mengubah kode dashboard menjadi file siap pakai di folder `frontend/dist`. Backend menyajikan folder ini. | `✓ built in ...ms` |

**Langkah 2 — siapkan backend (folder `backend`)**

Linux / macOS:

```bash
cd ../backend                                # dari frontend pindah ke backend
python3 -m venv .venv                        # buat "virtual environment" Python
.venv/bin/pip install -r requirements.txt    # pasang library backend
```

Windows (PowerShell):

```powershell
cd ..\backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
```

| Perintah | Fungsi |
|---|---|
| `python3 -m venv .venv` | Membuat folder `.venv` berisi Python khusus project ini, agar library-nya tidak bercampur dengan Python sistem |
| `pip install -r requirements.txt` | Memasang library backend (FastAPI, Uvicorn) ke dalam `.venv`. Berhasil jika diakhiri `Successfully installed ...` |

### 5.2 Mode biasa — menjalankan dashboard untuk dipakai (1 terminal)

Ini cara sehari-hari. Hanya **backend** yang dijalankan; dashboard ikut
tersedia di alamat yang sama.

Linux / macOS:

```bash
cd ~/Documents/PlatformIO/Projects/AquaSun/backend
AQUASUN_DEVICE_KEY=aquasun-rahasia-123 AQUASUN_ADMIN_TOKEN=admin-ku .venv/bin/python main.py
```

Windows (PowerShell):

```powershell
cd $HOME\Documents\PlatformIO\Projects\AquaSun\backend
$env:AQUASUN_DEVICE_KEY="aquasun-rahasia-123"
$env:AQUASUN_ADMIN_TOKEN="admin-ku"
.venv\Scripts\python main.py
```

- Ganti `aquasun-rahasia-123` dengan `DEVICE_KEY` yang kamu isi di `include/config.h`.
- Ganti `admin-ku` dengan kata sandi admin pilihanmu (dipakai saat menyimpan pengaturan dari dashboard).

Server siap jika muncul:

```
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
```

Lalu buka **http://localhost:8000** di browser. **Biarkan terminal tetap
terbuka** selama dashboard dipakai; menutup terminal = mematikan server.
Untuk mematikan server, tekan **Ctrl + C** di terminal tersebut.

> **Penting:** `AQUASUN_DEVICE_KEY` harus **sama persis** dengan `DEVICE_KEY` di
> `include/config.h`. Jika berbeda, data dari ESP32 akan ditolak.

> **Alternatif: mengaktifkan venv.** Daripada mengetik `.venv/bin/python`, kamu bisa
> menjalankan `source .venv/bin/activate` (Windows: `.venv\Scripts\Activate.ps1`)
> sekali; awalan `(.venv)` akan muncul di terminal, lalu cukup ketik `python main.py`.
> Keluar dari venv dengan `deactivate`.

### 5.3 Mode development — `npm run dev` saat mengedit tampilan (2 terminal)

Gunakan mode ini jika kamu **mengubah kode dashboard** di folder
`frontend/src`. Setiap kali file disimpan, tampilan di browser langsung
berubah tanpa perlu build ulang.

Butuh **dua terminal yang berjalan bersamaan**
(di VS Code: klik ikon **+** di panel terminal untuk membuka terminal kedua).

**Terminal 1 — backend** (tetap dibutuhkan, karena data berasal dari sini):

```bash
cd ~/Documents/PlatformIO/Projects/AquaSun/backend
AQUASUN_DEVICE_KEY=aquasun-rahasia-123 AQUASUN_ADMIN_TOKEN=admin-ku .venv/bin/python main.py
```

**Terminal 2 — dashboard mode development:**

```bash
cd ~/Documents/PlatformIO/Projects/AquaSun/frontend
npm run dev
```

Tanda berhasil di terminal 2:

```
  VITE v8.x.x  ready in 300 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.1.10:5173/
```

Buka **http://localhost:5173** (bukan 8000). Alamat `Network` bisa dibuka
dari HP di Wi-Fi yang sama.

| | Mode biasa (5.2) | Mode development (5.3) |
|---|---|---|
| Alamat dashboard | `http://localhost:8000` | `http://localhost:5173` |
| Terminal yang jalan | 1 (backend) | 2 (backend + `npm run dev`) |
| Perubahan kode dashboard | Harus `npm run build` lalu refresh browser | Langsung tampil otomatis |
| Cocok untuk | Pemakaian sehari-hari | Mengedit tampilan |

> Di mode development, permintaan data (`/api` dan `/ws`) diteruskan otomatis ke
> backend di port 8000. Jika backend berjalan di port/komputer lain, jalankan
> `AQUASUN_BACKEND=http://192.168.1.10:8000 npm run dev`.

**Setelah selesai mengedit:** hentikan `npm run dev` (Ctrl + C), lalu
jalankan `npm run build` di folder `frontend` agar perubahan juga muncul di
mode biasa (port 8000). Backend tidak perlu dimatikan — cukup refresh browser.

### 5.4 Pengaturan server lain (opsional)

Ditulis di depan perintah menjalankan backend, sama seperti `AQUASUN_DEVICE_KEY`:

| Variabel | Nilai awal | Fungsi |
|---|---|---|
| `AQUASUN_PORT` | `8000` | Port server. Contoh: `AQUASUN_PORT=9000 ... .venv/bin/python main.py` |
| `AQUASUN_DB` | `aquasun.db` | Lokasi file database (default di folder `backend`) |
| `AQUASUN_DEVICE_ID` | `aquasun_001` | ID perangkat yang ditampilkan (harus sama dengan `DEVICE_ID` di `config.h`) |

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
| **Dashboard** | Tegangan, arus, daya input (gabungan panel + generator), energi hari ini; status ESP32/Wi-Fi/INA226; posisi panel & sensor cahaya; grafik (1 jam – 7 hari); statistik energi harian/mingguan/bulanan |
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
| Arus mentok di ±0,8 A | Arus panel + generator melebihi batas shunt R100 → ganti shunt R010 dan ubah `config.h`. |
| Arus tetap 0 saat generator diputar | Periksa dioda bridge & dioda D2 (arah katoda), dan pastikan tegangan generator lebih dari ±1 V: arusnya melewati 3 dioda Schottky (2 di bridge + D2) yang masing-masing "memakan" ±0,3–0,4 V. |
| Motor/generator berputar sendiri saat panel terkena cahaya | Dioda D2 belum terpasang atau terbalik — arus panel mengalir balik ke motor. |
| Servo bergetar / ESP32 restart sendiri | Servo diberi daya dari ESP32 → pakai 5 V terpisah + kapasitor, dan satukan GND. |
| Simpan pengaturan: "Admin token is wrong" | Isi admin token sama dengan `AQUASUN_ADMIN_TOKEN` saat menyalakan server. |
| `npm` / `python` tidak dikenal | Software belum terpasang atau belum masuk PATH → pasang ulang (lihat [bagian 1](#1-yang-perlu-disiapkan)), lalu buka terminal baru. |

Panduan pengujian lebih lengkap: **[docs/testing.md](docs/testing.md)**.

---

## Kumpulan perintah penting

Ringkasan semua perintah, dikelompokkan menurut **folder tempat menjalankannya**.
Contoh di bawah memakai Linux/macOS; untuk Windows lihat catatan di bawah tabel.

### Di folder root (`AquaSun/`) — firmware ESP32

| Tujuan | Perintah |
|---|---|
| Build firmware | `pio run` |
| Upload ke ESP32 | `pio run -t upload` |
| Lihat pesan ESP32 | `pio device monitor` (keluar: Ctrl + C) |
| Lihat port USB | `pio device list` |
| Bersihkan hasil build | `pio run -t clean` |

### Di folder `frontend/` — dashboard

| Tujuan | Perintah | Kapan |
|---|---|---|
| Pasang library | `npm install` | Pertama kali, atau setelah `package.json` berubah |
| Mode development | `npm run dev` | Saat mengedit tampilan (buka `http://localhost:5173`) |
| Build dashboard | `npm run build` | Setelah selesai mengedit, agar tampil di port 8000 |

### Di folder `backend/` — server

| Tujuan | Perintah | Kapan |
|---|---|---|
| Buat virtual environment | `python3 -m venv .venv` | Pertama kali |
| Pasang library | `.venv/bin/pip install -r requirements.txt` | Pertama kali |
| Jalankan server | `AQUASUN_DEVICE_KEY=... AQUASUN_ADMIN_TOKEN=... .venv/bin/python main.py` | Setiap kali mau memakai dashboard |
| Pasang library tes | `.venv/bin/pip install -r requirements-dev.txt` | Sekali, sebelum menjalankan tes |
| Jalankan tes | `.venv/bin/python -m pytest` | Setelah mengubah kode backend |
| Mulai dari database kosong | Matikan server, hapus file `aquasun.db`, lalu jalankan server lagi | Jika ingin menghapus semua data lama |

**Windows:** ganti `.venv/bin/` dengan `.venv\Scripts\`, `python3` dengan
`python`, dan isi variabel lingkungan dengan `$env:NAMA="nilai"` di baris
terpisah sebelum menjalankan `.venv\Scripts\python main.py`.

### Urutan singkat dari nol sampai dashboard tampil

```bash
# 1. Firmware (folder root)
cd ~/Documents/PlatformIO/Projects/AquaSun
pio run -t upload

# 2. Dashboard (folder frontend) — sekali saja
cd frontend
npm install
npm run build

# 3. Backend (folder backend) — persiapan sekali saja
cd ../backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# 4. Jalankan server (setiap kali)
AQUASUN_DEVICE_KEY=aquasun-rahasia-123 AQUASUN_ADMIN_TOKEN=admin-ku .venv/bin/python main.py

# 5. Buka http://localhost:8000 di browser
# 6. Hubungkan ESP32 ke Wi-Fi lewat hotspot "AquaSun-Setup" (bagian 6)
```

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

- Mengedit tampilan dashboard: lihat [5.3 Mode development](#53-mode-development--npm-run-dev-saat-mengedit-tampilan-2-terminal).
- Menjalankan tes backend: lihat [Kumpulan perintah penting](#kumpulan-perintah-penting).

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
