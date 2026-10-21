FROM nginx:1.27-alpine

# Eigene Server-Konfiguration (statische Dateien + Reverse Proxy auf die API)
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public /usr/share/nginx/html

EXPOSE 80
