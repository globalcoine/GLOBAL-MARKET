"use strict";

const SUPABASE_URL = "https://elyfvumqlzpnlqqbapbx.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_S9aO-XkkN_5y2oF0RmiDsA_bhG4rW_g";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getBaseUrl(req) {
  const forwardedHost = req.headers["x-forwarded-host"];
  const host = String(forwardedHost || req.headers.host || "global-market-seller.vercel.app")
    .split(",")[0]
    .trim();
  const safeHost = /^[a-z0-9.-]+(?::\d+)?$/i.test(host)
    ? host
    : "global-market-seller.vercel.app";
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "https")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const protocol = forwardedProto === "http" ? "http" : "https";
  return protocol + "://" + safeHost;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send("Method not allowed");
  }

  const productId = String(req.query?.id || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
    return res.status(400).send("Invalid product link");
  }

  try {
    const query = new URLSearchParams({
      select: "id,name,name_en,description,description_en,price,price_eur,image_url,image_urls,category,stock",
      id: "eq." + productId,
      is_active: "eq.true",
      approval_status: "eq.approved",
      stock: "gt.0",
      limit: "1"
    });

    const response = await fetch(SUPABASE_URL + "/rest/v1/products?" + query.toString(), {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error("Product lookup failed: " + response.status);
    }

    const products = await response.json();
    const product = Array.isArray(products) ? products[0] : null;

    if (!product) {
      return res.status(404).send("This product is no longer available.");
    }

    const baseUrl = getBaseUrl(req);
    const title = product.name || product.name_en || "GLOBAL MARKET product";
    const description = product.description || product.description_en || "Discover this product on International Global Market.";
    const image = product.image_url || (Array.isArray(product.image_urls) ? product.image_urls[0] : "") || "";
    const price = Number(product.price_eur ?? product.price ?? 0);
    const formattedPrice = "€" + (Number.isFinite(price) ? price : 0).toFixed(2);
    const socialTitle = title + " | " + formattedPrice + " | GLOBAL MARKET";
    const socialDescription = (formattedPrice + " • Shop Now – Buy Now at International Global Market. " + description).slice(0, 300);
    const productUrl = baseUrl + "/api/share-product?id=" + encodeURIComponent(product.id);
    const shopUrl = baseUrl + "/?product=" + encodeURIComponent(product.id) + "&shop=1";

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");

    return res.status(200).send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} | International Global Market</title>
  <meta name="description" content="${escapeHtml(socialDescription)}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="International Global Market">
  <meta property="og:title" content="${escapeHtml(socialTitle)}">
  <meta property="og:description" content="${escapeHtml(socialDescription)}">
  <meta property="og:url" content="${escapeHtml(productUrl)}">
  ${image ? '<meta property="og:image" content="' + escapeHtml(image) + '">' : ""}
  ${image ? '<meta property="og:image:alt" content="' + escapeHtml(title) + '">' : ""}
  <meta property="product:price:amount" content="${Number.isFinite(price) ? price.toFixed(2) : "0.00"}">
  <meta property="product:price:currency" content="EUR">
  <meta property="product:availability" content="in stock">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(socialTitle)}">
  <meta name="twitter:description" content="${escapeHtml(socialDescription)}">
  ${image ? '<meta name="twitter:image" content="' + escapeHtml(image) + '">' : ""}
  <style>
    *{box-sizing:border-box}body{margin:0;padding:24px;background:#f7faf8;color:#14221f;font-family:Arial,sans-serif}
    main{max-width:560px;margin:5vh auto;padding:22px;border:1px solid #e3ebe6;border-radius:18px;background:#fff;box-shadow:0 12px 35px #163c2b12}
    img{display:block;width:100%;max-height:380px;object-fit:contain;border-radius:12px;background:#f8faf8}
    h1{font-size:24px;line-height:1.3;margin:20px 0 8px}p{color:#66736e;line-height:1.6}
    .price{font-size:23px;font-weight:700;color:#147d62;margin:14px 0 22px}
    a{display:block;padding:15px 18px;text-align:center;border-radius:10px;background:#147d62;color:#fff;text-decoration:none;font-weight:700}
    .brand{text-align:center;color:#147d62;font-size:12px;font-weight:700;letter-spacing:1.4px;margin-bottom:18px}
  </style>
</head>
<body>
  <main>
    <div class="brand">INTERNATIONAL GLOBAL MARKET</div>
    ${image ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) + '">' : ""}
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p>
    <div class="price">${formattedPrice}</div>
    <a href="${escapeHtml(shopUrl)}">Shop Now</a>
    <p style="text-align:center;font-size:12px;margin-bottom:0">Discover more products at International Global Market.</p>
  </main>
</body>
</html>`);
  } catch (error) {
    console.error("GLOBAL MARKET share page error:", error);
    return res.status(500).send("Unable to load this product right now.");
  }
};
