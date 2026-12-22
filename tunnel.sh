#!/data/data/com.termux/files/usr/bin/sh
# Jalankan aplikasi di HP (IP rumah -> YouTube/Komiku/anime tidak memblokir) dan buka ke internet
# lewat Cloudflare Tunnel resmi. Pakai di Termux:  sh tunnel.sh
set -e
pkg install -y python cloudflared >/dev/null 2>&1 || true
pip install -q -r requirements.txt
export APP_PASSWORD="${APP_PASSWORD:-}"
if [ -z "$APP_PASSWORD" ]; then
  echo "PERINGATAN: tanpa kata sandi, siapa pun yang tahu link bisa memakai aplikasi (dan IP HP Anda)."
  echo "Disarankan:  APP_PASSWORD=rahasia123 sh tunnel.sh"
fi
python app.py &
sleep 3
echo "Tunggu alamat https://....trycloudflare.com di bawah, lalu buka di browser mana pun:"
cloudflared tunnel --url http://localhost:5000
