import type { NextConfig } from "next";

/**
 * Cabeçalhos de segurança em todas as respostas:
 * - a app não pode ser embebida noutros sites (clickjacking);
 * - o browser não adivinha tipos de ficheiro;
 * - o endereço completo não é enviado para sites externos;
 * - câmara, microfone, localização e pagamentos ficam desligados.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * Páginas da reserva (Mirai): o pagamento precisa de enviar o cliente ao banco (3D Secure), de abrir janelas
 * e de usar Google Pay / Apple Pay. O resto da proteção mantém-se igual.
 */
const bookingHeaders = securityHeaders.map((h) => ({
  "Content-Security-Policy": { key: h.key, value: "frame-ancestors 'self' https://*.mirai.com; base-uri 'self'; object-src 'none'; form-action 'self' https:" },
  "X-Frame-Options": { key: h.key, value: "SAMEORIGIN" },
  "Permissions-Policy": { key: h.key, value: h.value.replace("payment=()", "payment=*") },
  "Cross-Origin-Opener-Policy": { key: h.key, value: "same-origin-allow-popups" },
}[h.key] ?? h));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Só as imagens carregadas para o site são redimensionadas; guardam-se um ano, porque cada imagem nova tem outro endereço.
  images: { deviceSizes: [640, 1080, 1920], imageSizes: [384], localPatterns: [{ pathname: "/api/site/media" }], minimumCacheTTL: 31536000 },
  // Bibliotecas de email: correm tal como vêm, sem serem empacotadas (abrem ligações diretas ao servidor de email).
  serverExternalPackages: ["imapflow", "nodemailer"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/site/:step(bookingstep[123])", headers: bookingHeaders },
      { source: "/site/:lang(en|es|fr)/:step(bookingstep[123])", headers: bookingHeaders },
      // Fontes e imagens estáticas: guardadas no browser 30 dias em vez de revalidadas a cada visita.
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
      { source: "/:file(umbral-logo-white.png|umbral-icon.png|favicon.svg)", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
    ];
  },
};

export default nextConfig;
