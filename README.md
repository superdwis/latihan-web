# Sales Pulse Dashboard

Dashboard Next.js untuk membaca Google Sheets secara langsung.

## Menjalankan

```bash
cd dashboard
npm install
npm run dev
```

Buka `http://localhost:3000`.

## Sumber data live

API mengambil CSV dari spreadsheet Google Sheets yang dikonfigurasi di `app/api/sales/route.ts`. Spreadsheet perlu dibagikan sebagai **Anyone with the link / Viewer**. Dashboard mengambil ulang data setiap 10 detik dan menggunakan `Cache-Control: no-store`, sehingga perubahan pada spreadsheet akan muncul otomatis.

Fitur yang tersedia: pencarian, filter kategori dan kota, sorting kolom, pagination, ekspor hasil filter, serta chart batang, donat, dan tren bulanan.

## Mengaktifkan CRUD

Google Sheets tidak menerima write melalui URL CSV publik. Template webhook tersedia di `apps-script/Code.gs`. Buka Google Apps Script, tempel kode tersebut, lalu deploy sebagai **Web app** dengan `Execute as: Me` dan `Who has access: Anyone`. Tidak perlu membuat trigger. Isi URL deploy pada `.env.local`:

```env
SALES_SHEETS_WRITE_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
ECOMMERCE_SHEETS_WRITE_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
```

Setelah server dimulai ulang, tombol CRUD pada dashboard akan meneruskan create, update, dan delete ke spreadsheet sumber yang dipilih.