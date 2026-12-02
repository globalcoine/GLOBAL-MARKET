(() => {
  "use strict";

  // ==========================================
  // GLOBAL MARKET - COMPLETE APPLICATION - FIXED
  // ==========================================

  const supabase = window.supabaseClient;
  const app = document.getElementById("global-market-app");

  if (!supabase || !app) {
    console.error(
      "GLOBAL MARKET: Supabase or app container missing."
    );
    return;
  }

  const CART_KEY = "global_market_cart";

  const money = value => {
    const number = Number(value || 0);
    return "€" + (
      Number.isFinite(number) ? number : 0
    ).toFixed(2);
  };

  let currentUser = null;
  let currentProfile = null;
  let currentSeller = null;

  let publicProducts = [];
  let cart = readCart();

  let checkoutInProgress = false;
  let cartRevision = 0;

  // ==========================================
  // SECURITY AND GENERAL HELPERS
  // ==========================================

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]
    );
  }

  function showMessage(message, type = "info") {
    let box = document.getElementById("gm-message");
    if (!box) {
      box = document.createElement("div");
      box.id = "gm-message";
      app.prepend(box);
    }
    box.textContent = String(message || "");
    box.className = "gm-message gm-" + type;
    box.style.cssText =
      "padding:12px;" +
      "margin:12px 0;" +
      "border-radius:8px;" +
      "background:" + (
        type === "error" ? "#fee2e2" :
        type === "success" ? "#dcfce7" :
        "#e0f2fe"
      ) + ";" +
      "color:#222;";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function formatDate(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }
    return date.toLocaleString();
  }

  function getPrice(product) {
    const value = Number(
      product?.price_eur ?? product?.price ?? 0
    );
    return (
      Number.isFinite(value) && value >= 0
    ) ? value : 0;
  }

  function getProductName(product) {
    return (
      product?.name_en ||
      product?.name ||
      "Product"
    );
  }

  function getProductImage(product) {
    const url = String(product?.image_url || "").trim();
    if (!/^https?:\/\//i.test(url)) {
      return "";
    }
    return url;
  }

  function subscriptionIsActive(seller) {
    if (!seller) return false;
    const expiry = seller.subscription_expires_at
      ? new Date(
          seller.subscription_expires_at
       
