
(() => {
  "use strict";

  // =====================================================
  // GLOBAL MARKET — PART 1/5
  // CORE, CONFIGURATION, HELPERS AND PUBLIC PRODUCTS
  // =====================================================

  const supabase = window.supabaseClient;
  const app = document.getElementById("global-market-app");

  if (!supabase || !app) {
    console.error(
      "GLOBAL MARKET: Supabase client or app container is missing."
    );
    return;
  }

  // -----------------------------------------------------
  // STORAGE KEYS
  // -----------------------------------------------------

  const CART_KEY = "global_market_cart";
  const PENDING_ORDER_KEY = "global_market_pending_order";

  // -----------------------------------------------------
  // APPLICATION STATE
  // -----------------------------------------------------

  let currentUser = null;
  let currentProfile = null;
  let currentSeller = null;
let sellerSignupMode = false;
  let publicProducts = [];
  let selectedPublicCategory = "all";
  let reviewStats = {};
  let currentOrders = [];

  let recoveryMode = false;
  let gmCartOpen = false;
  let gmActiveFloatingPanel = null;

  let gmLightboxImages = [];
  let gmLightboxIndex = 0;

  const selectedProductSizes = {};
    const selectedProductColors = {};
  const ORDER_STATUSES = [
    "pending",
    "paid",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled"
  ];

  const FASHION_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
  const SHOE_SIZES = ["EU 36", "EU 37", "EU 38", "EU 39", "EU 40", "EU 41", "EU 42", "EU 43", "EU 44", "EU 45"];

  // Detect apparel type from category, product name and description.
  const getProductTypeText = product =>
    [product?.category, product?.name, product?.name_en, product?.description, product?.description_en]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

  const isShoeProduct = product =>
    /shoe|shoes|footwear|sneaker|sneakers|trainer|trainers|boot|boots|heel|heels|sandals|slippers|کفش/i
      .test(getProductTypeText(product));

  const isFashionProduct = product =>
    /fashion|clothing|apparel|jacket|coat|shirt|t-shirt|tee|hoodie|sweater|dress|trouser|pants|jeans|shorts|skirt|blouse|لباس|پیراهن|جاکت|کاپشن/i
      .test(getProductTypeText(product));

  const getProductSizes = product => {
    // An explicit empty array means the seller chose not to offer sizes.
    // Null/undefined keeps legacy auto-detection for older products.
    if (Array.isArray(product?.sizes)) {
      return product.sizes.map(size => String(size).trim()).filter(Boolean);
    }
    return isShoeProduct(product)
      ? SHOE_SIZES
      : isFashionProduct(product)
        ? FASHION_SIZES
        : [];
  };

  // -----------------------------------------------------
  // GENERAL HELPERS
  // -----------------------------------------------------

  const money = value =>
    "€" + Number(value || 0).toFixed(2);

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const safeNumber = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };

  const getProductPrice = product =>
    safeNumber(
      product?.price_eur ?? product?.price,
      0
    );

  const getProductImages = product => {
    const images = [];

    if (Array.isArray(product?.image_urls)) {
      images.push(...product.image_urls);
    }

    if (product?.image_url) {
      images.unshift(product.image_url);
    }

    return [...new Set(
      images.filter(url =>
        typeof url === "string" &&
        /^https?:\/\//i.test(url)
      )
    )];
  };

  const getColorImage = (product, color) => {
    if (!color) return "";

    const wanted = String(color).trim().toLowerCase();
    const mappings = product?.color_images;

    if (mappings && typeof mappings === "object") {
      const match = Object.entries(mappings).find(([key]) =>
        String(key).trim().toLowerCase() === wanted
      );
      const url = match?.[1];
      if (typeof url === "string" && /^https?:\/\//i.test(url)) {
        return url;
      }
    }

    // If the seller uploaded exactly one image per color, use the same order.
    const colors = Array.isArray(product?.colors)
      ? product.colors.map(raw => {
          const value = String(raw).trim();
          const separator = value.lastIndexOf("|");
          return separator >= 0 ? value.slice(0, separator).trim() : value;
        })
      : [];
    const images = Array.isArray(product?.image_urls)
      ? product.image_urls.filter(url =>
          typeof url === "string" && /^https?:\/\//i.test(url)
        )
      : [];

    if (colors.length > 0 && colors.length === images.length) {
      const index = colors.findIndex(item =>
        item.toLowerCase() === wanted
      );
      if (index >= 0) return images[index];
    }

    return "";
  };

  const withTimeout = (promise, milliseconds = 15000) => {
    let timeoutId;

    const timeout = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("Request timed out."));
      }, milliseconds);
    });

    return Promise.race([
      promise,
      timeout
    ]).finally(() => {
      clearTimeout(timeoutId);
    });
  };

  const getCart = () => {
    try {
      const value = JSON.parse(
        localStorage.getItem(CART_KEY) || "[]"
      );

      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error("GLOBAL MARKET cart read error:", error);
      return [];
    }
  };

  const saveCart = cart => {
    try {
      localStorage.setItem(
        CART_KEY,
        JSON.stringify(cart)
      );
    } catch (error) {
      console.error("GLOBAL MARKET cart save error:", error);
      showMessage(
        "Unable to save your cart on this device.",
        "error"
      );
    }
  };

  const showMessage = (message, type = "info") => {
    let container = document.getElementById(
      "gm-message-container"
    );

    if (!container) {
      container = document.createElement("div");
      container.id = "gm-message-container";
      container.setAttribute("role", "status");
      container.setAttribute("aria-live", "polite");

      document.body.appendChild(container);
    }

    const notice = document.createElement("div");
    notice.className = `gm-message gm-message-${type}`;
    notice.textContent = String(message);

    container.appendChild(notice);

    window.setTimeout(() => {
      notice.remove();

      if (!container.children.length) {
        container.remove();
      }
    }, 5000);
  };

  const setButtonLoading = (
    button,
    loading,
    loadingText = "Please wait..."
  ) => {
    if (!button) return;

    if (loading) {
      button.dataset.originalText =
        button.textContent.trim();

      button.disabled = true;
      button.textContent = loadingText;
    } else {
      button.disabled = false;

      if (button.dataset.originalText) {
        button.textContent =
          button.dataset.originalText;

        delete button.dataset.originalText;
      }
    }
  };

  const getErrorMessage = error =>
    error?.message ||
    error?.error_description ||
    "Something went wrong. Please try again.";

  // -----------------------------------------------------
  // BASIC PAGE STYLES
  // -----------------------------------------------------

  function pageStyles() {
    if (document.getElementById("gm-runtime-styles")) {
      return;
    }

    const style = document.createElement("style");
    style.id = "gm-runtime-styles";

    style.textContent = `
      #gm-message-container {
        position: fixed;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 100000;
        width: min(92%, 440px);
        display: grid;
        gap: 8px;
        pointer-events: none;
      }

      .gm-message {
        padding: 13px 16px;
        border-radius: 12px;
        background: #ffffff;
        color: #14221f;
        box-shadow: 0 5px 25px rgba(0,0,0,.15);
        font-size: 14px;
        line-height: 1.5;
        pointer-events: auto;
      }

      .gm-message-success {
        border-left: 4px solid #147d62;
      }

      .gm-message-error {
        border-left: 4px solid #c0392b;
      }

      .gm-message-info {
        border-left: 4px solid #3978b8;
      }

      .gm-floating-dock {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
        margin: 14px 0;
        position: relative;
        z-index: 20;
      }

      .gm-dock-button {
        border: 1px solid #dce7e1;
        background: #ffffff;
        color: #14221f;
        border-radius: 10px;
        padding: 10px 13px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }

      .gm-dock-button.active {
        background: #147d62;
        border-color: #147d62;
        color: #ffffff;
      }

      .gm-floating-window {
        display: none;
        position: relative;
        z-index: 30;
        margin: 12px 0 18px;
        padding: 16px;
        background: #ffffff;
        border: 1px solid #dce7e1;
        border-radius: 15px;
        box-shadow: 0 10px 30px rgba(20,34,31,.12);
      }

      .gm-floating-window.open {
        display: block;
      }

      .gm-product-details-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99990;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 14px;
        background: rgba(8, 18, 14, .72);
        box-sizing: border-box;
      }

      .gm-product-details-dialog {
        width: min(720px, 100%);
        max-height: calc(100dvh - 28px);
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        padding: 14px;
        border-radius: 18px;
        background: #fff;
        box-shadow: 0 20px 70px rgba(0,0,0,.3);
        box-sizing: border-box;
      }

      .gm-product-details-header {
        position: sticky;
        top: -14px;
        z-index: 5;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin: -14px -14px 12px;
        padding: 12px 14px;
        background: #fff;
        border-bottom: 1px solid #e5eee9;
      }

      .gm-product-details-close {
        flex: 0 0 38px;
        width: 38px;
        height: 38px;
        border: 0;
        border-radius: 10px;
        background: #edf3ef;
        color: #173c30;
        font-size: 25px;
        cursor: pointer;
      }

      .gm-product-details-dialog .gm-product-card {
        width: 100%;
        max-width: 100%;
        padding: 8px !important;
        border: 0;
        box-shadow: none;
      }

      .gm-product-details-dialog .gm-product-main-image {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        height: min(48vh, 420px) !important;
        max-height: 420px !important;
        object-fit: cover !important;
        object-position: center center !important;
        margin: 0 auto 8px !important;
        background: #f7f9f7 !important;
      }

      .gm-product-details-dialog .gm-product-gallery img {
        width: 58px !important;
        height: 58px !important;
      }

      .gm-product-details-dialog .gm-color-option {
        width: 58px !important;
        height: 58px !important;
        min-width: 58px !important;
      }

      .gm-product-details-dialog .gm-size-options button {
        min-width: 42px !important;
        padding: 9px 12px !important;
        font-size: 13px !important;
      }

      .gm-details-quantity {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin: 14px 0;
        padding: 12px;
        border: 1px solid #e0eae4;
        border-radius: 12px;
        background: #f7faf8;
      }

      .gm-details-quantity-controls {
        display: flex;
        align-items: center;
        gap: 14px;
      }

      .gm-details-quantity-controls button {
        width: 40px;
        height: 40px;
        border: 1px solid #cbdcd2;
        border-radius: 10px;
        background: #fff;
        color: #147d62;
        font-size: 24px;
        font-weight: 700;
        cursor: pointer;
      }

      .gm-details-quantity-controls span {
        min-width: 24px;
        text-align: center;
        font-size: 18px;
        font-weight: 700;
      }

      .gm-product-details-dialog .gm-product-card h3 {
        font-size: 20px !important;
      }

      .gm-product-details-dialog .gm-product-card > p {
        font-size: 14px !important;
      }

      .gm-product-details-dialog .gm-product-card > .gm-row button {
        min-height: 46px;
        font-size: 14px !important;
      }

      @media (max-width: 600px) {
        .gm-product-details-backdrop {
          inset: 0;
          padding: 16px !important;
          align-items: center;
          justify-content: center;
        }
        .gm-product-details-dialog {
          box-sizing: border-box !important;
          width: calc(100vw - 48px) !important;
          max-width: calc(100vw - 48px) !important;
          max-height: calc(100dvh - 100px) !important;
          margin: 0 auto !important;
          padding: 10px;
          border-radius: 16px;
          border-radius: 12px;
        }
        .gm-product-details-header {
          padding: 5px 0;
          margin-bottom: 4px;
        }
        .gm-product-details-dialog .gm-product-card {
          padding: 3px !important;
        }
        .gm-product-details-dialog .gm-product-main-image {
          display: block !important;
          width: 100% !important;
          height: clamp(160px, 32vh, 280px) !important;
          max-height: 280px !important;
          object-fit: contain !important;
          object-position: center !important;
          margin: 0 auto 8px !important;
          background: #f7f9f7 !important;
          border-radius: 10px;
        }
        /* Lightbox sizing is controlled in the final lightbox rules below. */
        .gm-product-details-dialog .gm-product-gallery {
          gap: 5px !important;
          margin: 4px 0 !important;
        }
        .gm-product-details-dialog .gm-product-gallery img {
          width: 38px !important;
          height: 38px !important;
        }
        .gm-product-details-dialog .gm-color-option {
          width: 40px !important;
          height: 40px !important;
          min-width: 40px !important;
        }
        .gm-product-details-dialog .gm-color-options,
        .gm-product-details-dialog .gm-size-options {
          gap: 5px !important;
          margin: 5px 0 !important;
        }
        .gm-product-details-dialog .gm-color-options p,
        .gm-product-details-dialog .gm-size-options p {
          margin: 3px 0 !important;
          font-size: 12px !important;
        }
        .gm-product-details-dialog .gm-size-options button {
          min-width: 34px !important;
          min-height: 32px !important;
          padding: 5px 8px !important;
          font-size: 12px !important;
        }
        .gm-details-quantity {
          margin: 5px 0 !important;
          padding: 5px 8px !important;
        }
        .gm-details-quantity-controls {
          gap: 9px !important;
        }
        .gm-details-quantity-controls button {
          width: 32px !important;
          height: 32px !important;
          font-size: 20px !important;
        }
        .gm-product-details-dialog .gm-product-card h3 {
          margin: 3px 0 !important;
          font-size: 16px !important;
        }
        .gm-product-details-dialog .gm-product-card > p {
          margin: 3px 0 !important;
          font-size: 12px !important;
        }
        .gm-product-details-dialog .gm-product-card > .gm-row {
          position: sticky;
          bottom: -7px;
          z-index: 3;
          gap: 6px !important;
          padding: 6px 0 2px;
          margin-top: 5px !important;
          background: #fff;
        }
        .gm-product-details-dialog .gm-product-card > .gm-row button {
          min-height: 38px !important;
          padding: 7px !important;
          font-size: 12px !important;
        }
      }

/* =========================================
   GLOBAL MARKET — ADD PRODUCT MODAL
========================================= */

.gm-product-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(10, 20, 17, 0.62);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
  z-index: 1000000;
}



[data-floating-panel="seller-add-product"] {
  display: none;
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(620px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  margin: 0;
  padding: 24px;
  background: #ffffff;
  border: 1px solid #dce7e1;
  border-radius: 20px;
  box-shadow: 0 25px 80px rgba(0, 0, 0, 0.25);
  z-index: 1000001;
  box-sizing: border-box;
}

[data-floating-panel="seller-add-product"].open {
  display: block;
}

[data-floating-panel="seller-add-product"] .gm-floating-window-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
  padding-bottom: 14px;
  border-bottom: 1px solid #e5eee9;
}

[data-floating-panel="seller-add-product"] #gm-add-product-form label {
  display: block;
  margin: 15px 0 7px;
  font-weight: 600;
  color: #263b33;
}

[data-floating-panel="seller-add-product"] #gm-add-product-form input,
[data-floating-panel="seller-add-product"] #gm-add-product-form textarea,
[data-floating-panel="seller-add-product"] #gm-add-product-form select {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid #d5e2db;
  border-radius: 10px;
  background: #fbfdfb;
  font-size: 15px;
}

[data-floating-panel="seller-add-product"] #gm-add-product-form textarea {
  min-height: 100px;
}

[data-floating-panel="seller-add-product"] .gm-product-size-builder {
  margin: 20px 0;
  padding: 16px;
  border: 1px solid #dce9e2;
  border-radius: 14px;
  background: linear-gradient(145deg, #f8fcf9, #f1f7f3);
}
.gm-product-size-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.gm-product-size-heading strong {
  display: block;
  color: #173c30;
  font-size: 16px;
}
.gm-product-size-heading small,
.gm-size-helper {
  display: block;
  margin-top: 5px;
  color: #66776f;
  font-size: 12px;
  line-height: 1.45;
}
.gm-size-required-tag {
  padding: 4px 8px;
  border-radius: 20px;
  background: #e6f1eb;
  color: #27664e;
  font-size: 11px;
  font-weight: 700;
}
.gm-size-check-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(64px, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.gm-size-check-grid[hidden] { display: none !important; }
.gm-size-check-grid > p {
  grid-column: 1 / -1;
  margin: 0 0 2px;
  color: #33483e;
  font-size: 13px;
  font-weight: 700;
}
.gm-size-check {
  display: flex !important;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  margin: 0 !important;
  padding: 6px 8px;
  border: 1px solid #d3e2d9;
  border-radius: 9px;
  background: #fff;
  cursor: pointer;
}
.gm-size-check:has(input:checked) {
  border-color: #147d62;
  background: #e8f4ee;
  color: #12634e;
}
.gm-size-check input {
  width: auto !important;
  margin: 0;
  accent-color: #147d62;
}
.gm-size-check span {
  font-size: 13px;
  font-weight: 700;
}

[data-floating-panel="seller-add-product"] #gm-add-product-form .gm-button {
  width: 100%;
  margin-top: 22px;
  padding: 14px;
  border-radius: 11px;
  background: #147d62;
  color: #ffffff;
  font-weight: 700;
}

@media (max-width: 600px) {
  [data-floating-panel="seller-add-product"] {
  position: fixed;
  top: 50%;
  left: 50%;
  bottom: auto;
  transform: translate(-50%, -50%);

  width: calc(100vw - 24px);
  max-height: calc(100dvh - 24px);

  overflow-y: auto;
  -webkit-overflow-scrolling: touch;

  padding: 17px;
  border-radius: 16px;

  z-index: 1000001;
}

      .gm-floating-window-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 12px;
      }

      .gm-floating-close {
        border: 0;
        border-radius: 8px;
        background: #f0f4f1;
        color: #14221f;
        font-size: 21px;
        width: 34px;
        height: 34px;
        cursor: pointer;
      }

      .gm-product-gallery {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        margin-top: 8px;
      }

      .gm-product-gallery button {
        border: 1px solid #dce7e1;
        background: #fff;
        padding: 2px;
        border-radius: 7px;
        cursor: pointer;
      }

      .gm-product-gallery img {
        width: 45px;
        height: 45px;
        object-fit: cover;
        border-radius: 5px;
      }

      .gm-product-main-image {
        width: 100%;
        max-height: 260px;
        object-fit: cover;
        border-radius: 12px;
      }

      .gm-size-options {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 10px 0;
      }

      .gm-size-options button {
        border: 1px solid #dce7e1;
        border-radius: 7px;
        background: #fff;
        padding: 7px 11px;
        cursor: pointer;
      }

      .gm-size-options button.active {
        background: #147d62;
        color: #fff;
        border-color: #147d62;
      }

      .gm-lightbox {
        position: fixed;
        inset: 0;
        z-index: 100001;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 0;
        overflow: hidden;
        background: rgba(0,0,0,.96);
      }

      .gm-lightbox.open {
        display: flex;
      }

      .gm-lightbox img {
        display: block;
        width: auto;
        height: auto;
        max-width: 90vw;
        max-height: 85dvh;
        object-fit: contain;
        object-position: center center;
        transform: none;
        margin: auto;
      }

      .gm-lightbox button {
        position: absolute;
        border: 0;
        background: rgba(255,255,255,.16);
        color: #fff;
        border-radius: 8px;
        padding: 10px 14px;
        font-size: 20px;
        cursor: pointer;
      }

      .gm-lightbox-close {
        top: 18px;
        right: 18px;
      }

      .gm-lightbox-prev {
        left: 15px;
        top: 50%;
      }

      .gm-lightbox-next {
        right: 15px;
        top: 50%;
      }

      @media (max-width: 600px) {
        .gm-floating-dock {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .gm-dock-button {
          width: 100%;
          min-height: 42px;
        }

        .gm-floating-window {
          padding: 12px;
        }

        /* Mobile panels are portaled to body and shown as true overlays. */
        .gm-floating-window.gm-mobile-portal,
        [data-floating-panel="seller-add-product"].gm-mobile-portal {
          position: fixed !important;
          top: calc(env(safe-area-inset-top, 0px) + 10px) !important;
          left: 50% !important;
          right: auto !important;
          bottom: auto !important;
          transform: translateX(-50%) !important;
          width: calc(100vw - 24px) !important;
          max-width: 720px !important;
          max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 20px) !important;
          overflow-y: auto !important;
          overscroll-behavior: contain;
          -webkit-overflow-scrolling: touch;
          margin: 0 !important;
          z-index: 1000001 !important;
          box-sizing: border-box !important;
        }

        /* Keep dashboard panels inside the visible mobile viewport. */
        .gm-floating-window:not([data-floating-panel="seller-add-product"]) {
          position: fixed !important;
          top: calc(env(safe-area-inset-top, 0px) + 10px) !important;
          left: 50% !important;
          right: auto !important;
          bottom: auto !important;
          transform: translateX(-50%) !important;
          width: calc(100vw - 24px) !important;
          max-width: 720px !important;
          max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 20px) !important;
          overflow-y: auto !important;
          overscroll-behavior: contain;
          -webkit-overflow-scrolling: touch;
          margin: 0 !important;
          z-index: 1000001 !important;
          box-sizing: border-box !important;
        }

        /* Place the Add Product form near the top instead of below the page. */
        [data-floating-panel="seller-add-product"] {
          top: calc(env(safe-area-inset-top, 0px) + 10px) !important;
          left: 50% !important;
          right: auto !important;
          bottom: auto !important;
          transform: translateX(-50%) !important;
          width: calc(100vw - 24px) !important;
          max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 20px) !important;
          overflow-y: auto !important;
          -webkit-overflow-scrolling: touch;
        }
      }

      /* Final mobile-safe product details image sizing */
      #gm-product-details-modal .gm-product-details-dialog .gm-product-card > img.gm-product-main-image {
        display: block !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        height: clamp(150px, 30vh, 250px) !important;
        max-height: 250px !important;
        object-fit: contain !important;
        object-position: center center !important;
        margin: 0 auto 8px !important;
        justify-self: stretch !important;
        align-self: stretch !important;
      }

      @media (max-width: 600px) {
        #gm-product-details-modal .gm-product-details-header {
          margin: -8px -8px 8px !important;
          padding: 8px 10px !important;
        }

        /* One authoritative mobile lightbox layout. */
        #gm-product-lightbox {
          position: fixed !important;
          inset: 0 !important;
          display: none;
          align-items: center !important;
          justify-content: center !important;
          padding: 64px 52px 56px !important;
          box-sizing: border-box !important;
          overflow: hidden !important;
          z-index: 100001 !important;
        }
        #gm-product-lightbox.open {
          display: flex !important;
        }
        #gm-product-lightbox img#gm-lightbox-image {
          display: block !important;
          width: auto !important;
          height: auto !important;
          max-width: 52vw !important;
          max-height: 42dvh !important;
          object-fit: contain !important;
          object-position: center center !important;
          transform: none !important;
          margin: auto !important;
          flex: 0 1 auto !important;
        }
        #gm-product-lightbox button {
          position: fixed !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          width: 44px !important;
          height: 44px !important;
          min-width: 44px !important;
          min-height: 44px !important;
          margin: 0 !important;
          padding: 0 !important;
          z-index: 100020 !important;
          visibility: visible !important;
          opacity: 1 !important;
          line-height: 1 !important;
        }
        #gm-product-lightbox .gm-lightbox-close {
          top: calc(env(safe-area-inset-top, 0px) + 10px) !important;
          right: 10px !important;
        }
        #gm-product-lightbox .gm-lightbox-prev {
          left: 6px !important;
          top: 50% !important;
          transform: translateY(-50%) !important;
        }
        #gm-product-lightbox .gm-lightbox-next {
          right: 6px !important;
          top: 50% !important;
          transform: translateY(-50%) !important;
        }
      }



      /* Final override: keep product image lightbox inside the visible viewport. */
      #gm-product-lightbox {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        height: 100dvh !important;
        box-sizing: border-box !important;
        display: none;
        align-items: center !important;
        justify-content: center !important;
        padding: 72px 56px 64px !important;
        overflow: hidden !important;
        z-index: 100001 !important;
        background: rgba(0,0,0,.96) !important;
      }
      #gm-product-lightbox.open {
        display: flex !important;
      }
      #gm-product-lightbox img#gm-lightbox-image {
        display: block !important;
        width: auto !important;
        height: auto !important;
        min-width: 0 !important;
        min-height: 0 !important;
        max-width: calc(100vw - 112px) !important;
        max-height: calc(100dvh - 136px) !important;
        object-fit: contain !important;
        object-position: center center !important;
        transform: none !important;
        margin: 0 auto !important;
        flex: 0 1 auto !important;
      }
      #gm-product-lightbox button {
        position: fixed !important;
        z-index: 100020 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        box-sizing: border-box !important;
        width: 44px !important;
        height: 44px !important;
        min-width: 44px !important;
        min-height: 44px !important;
        padding: 0 !important;
        border: 0 !important;
        border-radius: 10px !important;
        background: rgba(255,255,255,.22) !important;
        color: #fff !important;
        font-size: 28px !important;
        line-height: 1 !important;
        visibility: visible !important;
        opacity: 1 !important;
      }
      #gm-product-lightbox .gm-lightbox-close {
        top: calc(env(safe-area-inset-top, 0px) + 10px) !important;
        right: 10px !important;
      }
      #gm-product-lightbox .gm-lightbox-prev {
        left: 8px !important;
        top: 50% !important;
        transform: translateY(-50%) !important;
      }
      #gm-product-lightbox .gm-lightbox-next {
        right: 8px !important;
        top: 50% !important;
        transform: translateY(-50%) !important;
      }
      @media (max-width: 600px) {
        #gm-product-lightbox {
          padding: calc(env(safe-area-inset-top, 0px) + 62px) 48px 58px !important;
        }
        #gm-product-lightbox img#gm-lightbox-image {
          max-width: calc(100vw - 96px) !important;
          max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 130px) !important;
        }
        #gm-product-lightbox .gm-lightbox-close {
          top: calc(env(safe-area-inset-top, 0px) + 8px) !important;
          right: 8px !important;
        }
      }

    `;

    document.head.appendChild(style);
  }

 // -----------------------------------------------------
// PAGE HEADER
// -----------------------------------------------------

function header(title = "GLOBAL MARKET") {
  return `
    <header class="gm-page-header">
      <div class="gm-row">
        <div>
          <h1>${escapeHTML(title)}</h1>
          <p>Smart Global Marketplace</p>
        </div>
      </div>
    </header>
  `;
}


  // -----------------------------------------------------
  // PUBLIC PRODUCT LOADING
  // -----------------------------------------------------

  async function loadPublicProducts() {
    const { data, error } = await supabase
      .from("products")
      .select(`
        id,
        seller_id,
        name,
        name_en,
        description,
        description_en,
        price,
        price_eur,
        stock,
        category,
        sizes,
        colors,
        color_images,
        image_url,
        image_urls,
        video_url,
        is_active,
        approval_status,
        created_at
      `)
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .gt("stock", 0)
      .order("created_at", { ascending: false });

    if (error) {
      console.error(
        "GLOBAL MARKET products error:",
        error
      );
      throw error;
    }

    publicProducts = Array.isArray(data) ? data : [];

    // LOAD PUBLIC SELLER BANNERS
    const sellerIds = [
      ...new Set(
        publicProducts
          .map(product => product.seller_id)
          .filter(Boolean)
      )
    ];

    const sellerMap = {};

    if (sellerIds.length) {
      const {
        data: sellers,
        error: sellersError
      } = await supabase
        .from("public_seller_storefronts")
        .select("id, store_name, store_banner_url")
        .in("id", sellerIds);

      if (sellersError) {
        console.error(
          "GLOBAL MARKET seller banners error:",
          sellersError
        );
      } else {
        (sellers || []).forEach(seller => {
          sellerMap[seller.id] = seller;
        });
      }
    }

    // ATTACH SELLER STORE INFORMATION TO PRODUCTS
    publicProducts = publicProducts.map(product => {
      const seller = sellerMap[product.seller_id];

      return {
        ...product,
        seller_store_name: seller?.store_name || "",
        seller_banner_url: seller?.store_banner_url || ""
      };
    });

    await loadPublicReviewStats();

    renderPublicProducts();

    return publicProducts;
  }

  // -----------------------------------------------------
  // PUBLIC REVIEW STATISTICS
  // -----------------------------------------------------

  async function loadPublicReviewStats() {
    try {
      const { data, error } = await supabase
        .from("gm_product_review_stats")
        .select("*");

      if (error) throw error;

      reviewStats = {};

      (data || []).forEach(item => {
        reviewStats[item.product_id] = {
          average: safeNumber(
            item.average_rating,
            0
          ),
          count: safeNumber(
            item.review_count,
            0
          )
        };
      });
    } catch (error) {
      console.error(
        "GLOBAL MARKET review statistics error:",
        error
      );

      reviewStats = {};
    }
  }

  // -----------------------------------------------------
  // PUBLIC PRODUCT CARD
  // -----------------------------------------------------

  // Compact marketplace tile: full options stay inside Product Details.
  function productGridCard(product) {
    const images = getProductImages(product);
    const image = getColorImage(product, selectedProductColors[product.id]) || images[0] || "";
    const stats = reviewStats[product.id] || { average: 0, count: 0 };
    const title = product.name || product.name_en || "Product";
    return `
      <article class="gm-market-tile" data-action="open-product-details"
        data-product-id="${escapeHTML(product.id)}" tabindex="0" role="button"
        aria-label="View ${escapeHTML(title)} details">
        <div class="gm-market-tile-image">
          ${image ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" loading="lazy">` : '<div class="gm-market-no-image">No image available</div>'}
          <span class="gm-market-tile-stock">${safeNumber(product.stock)} in stock</span>
        </div>
        <div class="gm-market-tile-info">
          <h3>${escapeHTML(title)}</h3>
          <div class="gm-market-tile-price">${money(getProductPrice(product))}</div>
          <div class="gm-market-tile-meta">
            <span>${escapeHTML(product.category || "Other")}</span>
            <span>${stats.count ? `★ ${stats.average.toFixed(1)} · ${stats.count}` : "☆☆☆☆☆"}</span>
          </div>
          <span class="gm-market-view-details">View product <span aria-hidden="true">→</span></span>
        </div>
      </article>
    `;
  }

  function productCard(product) {
    const images = getProductImages(product);
    const selectedColor = selectedProductColors[product.id] || "";
    const firstImage = getColorImage(product, selectedColor) || images[0] || "";

    const stats = reviewStats[product.id] || {
      average: 0,
      count: 0
    };

    const productSizes = getProductSizes(product);

    const colorMap = {
      black: "#000000",
      white: "#ffffff",
      red: "#e53935",
      blue: "#2196f3",
      green: "#159447",
      yellow: "#ffeb3b",
      pink: "#f48fb1",
      gray: "#808080",
      grey: "#808080",
      brown: "#795548",
      purple: "#9c27b0",
      orange: "#ff9800"
    };

    return `
      <article class="gm-card gm-product-card"
        data-action="open-product-details"
        data-product-id="${escapeHTML(product.id)}">

        ${
          firstImage
            ? `
              <img
                class="gm-product-main-image"
                src="${escapeHTML(firstImage)}"
                alt="${escapeHTML(product.name || "Product")}"
                loading="lazy"
                data-action="open-product-image"
                data-product-id="${escapeHTML(product.id)}"
              >
            `
            : `
              <div class="gm-product-main-image">
                No image available
              </div>
            `
        }

        ${
          images.length > 1
            ? `
              <div class="gm-product-gallery">
                ${images.map((image, index) => `
                  <button
                    type="button"
                    data-action="select-product-image"
                    data-product-id="${escapeHTML(product.id)}"
                    data-image-index="${index}"
                    aria-label="View product image ${index + 1}">
                    <img
                      src="${escapeHTML(image)}"
                      alt=""
                      loading="lazy">
                  </button>
                `).join("")}
              </div>
            `
            : ""
        }
${
  product.video_url
    ? `
      <div class="gm-product-video">
        <video
          controls
          playsinline
          preload="metadata"
          style="
            width: 100%;
            max-height: 280px;
            border-radius: 12px;
            background: #000;
            margin: 12px 0;
          ">
          <source
            src="${escapeHTML(product.video_url)}"
            type="video/mp4">
          Your browser does not support video playback.
        </video>
      </div>
    `
    : ""
}
        <h3>${escapeHTML(product.name || "Product")}</h3>

        <p>
          ${escapeHTML(product.description || "")}
        </p>

        <p>
          <strong>${money(getProductPrice(product))}</strong>
        </p>

        <p>
          Category: ${escapeHTML(product.category || "Other")}
        </p>

        <p>
          Stock: ${safeNumber(product.stock)}
        </p>

        ${
          Array.isArray(product.colors) && product.colors.length
            ? `
              <div class="gm-color-options"
                data-product-colors="${escapeHTML(product.id)}">

                <p><strong>Select Color:</strong></p>

                ${product.colors.map(color => {
                  const rawColor = String(color).trim();
                  const separator = rawColor.lastIndexOf("|");
                  const colorName = separator >= 0 ? rawColor.slice(0, separator).trim() : rawColor;
                  const colorKey = colorName.toLowerCase();
                  const swatch = separator >= 0 ? rawColor.slice(separator + 1).trim() : (colorMap[colorKey] || colorName);
                  const colorImage = getColorImage(product, colorName);
                  const selected =
                    selectedProductColors[product.id] === colorName;

                  return `
                    <button
                      type="button"
                      class="gm-color-option ${selected ? "active" : ""}"
                      data-action="select-product-color"
                      data-product-id="${escapeHTML(product.id)}"
                      data-color="${escapeHTML(colorName)}"
                      aria-pressed="${selected ? "true" : "false"}"
                      title="${escapeHTML(colorName)}">

                      ${colorImage
                        ? '<img class="gm-color-image" src="' + escapeHTML(colorImage) + '" alt="' + escapeHTML(colorName) + '" loading="lazy">'
                        : '<span class="gm-color-image-placeholder" aria-hidden="true">?</span>'}
                    </button>
                  `;
                }).join("")}

              </div>
            `
            : ""
        }

        ${
          productSizes.length
            ? `
              <div class="gm-size-options"
                data-product-sizes="${escapeHTML(product.id)}">
                <p><strong>Select ${productSizes.some(size => String(size).startsWith("EU ")) ? "Shoe Size (EU)" : "Size"}:</strong></p>
                ${productSizes.map(size => `
                  <button
                    type="button"
                    data-action="select-product-size"
                    data-product-id="${escapeHTML(product.id)}"
                    data-size="${size}"
                    aria-pressed="${selectedProductSizes[product.id] === size ? "true" : "false"}"
                    class="${selectedProductSizes[product.id] === size ? "active" : ""}">
                    ${size}
                  </button>
                `).join("")}
              </div>
            `
            : ""
        }

        <p class="gm-product-rating">
          ${
            stats.count
              ? `
                <span class="gm-rating-stars"
                  aria-label="${stats.average.toFixed(1)} out of 5 stars">
                  ${Array.from({ length: 5 }, (_, index) =>
                    `<span class="${index < Math.round(stats.average) ? "gm-star-filled" : "gm-star-empty"}">${index < Math.round(stats.average) ? "★" : "☆"}</span>`
                  ).join("")}
                </span>

                <strong>${stats.average.toFixed(1)} / 5</strong>
                <span>(${stats.count} reviews)</span>
              `
              : `
                <span class="gm-rating-stars gm-rating-empty">
                  ☆☆☆☆☆
                </span>
                <span>No reviews yet</span>
              `
          }
        </p>

        <div class="gm-row">
          <button
            type="button"
            data-action="view-product-reviews"
            data-product-id="${escapeHTML(product.id)}">
            View Reviews
          </button>

          <button
            type="button"
            class="gm-button"
            data-action="add-cart"
            data-product-id="${escapeHTML(product.id)}">
            Add to Cart
          </button>

          <button
            type="button"
            class="gm-share-product-button"
            data-action="share-product"
            data-product-id="${escapeHTML(product.id)}"
            aria-label="Share ${escapeHTML(product.name || "product")}">
            Share Product
          </button>
        </div>
      </article>
    `;
  }

  // -----------------------------------------------------
  // PUBLIC PRODUCT DETAILS MODAL
  // -----------------------------------------------------

  function openProductDetails(productId) {
    const product = publicProducts.find(
      item => String(item.id) === String(productId)
    );

    if (!product) return;

    closeProductDetails();

    const modal = document.createElement("div");
    modal.id = "gm-product-details-modal";
    modal.className = "gm-product-details-backdrop";
    modal.dataset.action = "close-product-details";

    const initialQuantity = Math.max(0, Math.min(1, safeNumber(product.stock, 0)));

    let cardHTML = productCard(product).replace(
      'data-action="open-product-details"',
      ""
    );

    cardHTML = cardHTML.replace(
      '<div class="gm-row">\n          <button',
      `<div class="gm-details-quantity">
        <strong>Quantity</strong>
        <div class="gm-details-quantity-controls">
          <button type="button" data-action="details-quantity-down" aria-label="Decrease quantity">−</button>
          <span id="gm-details-quantity-value">${initialQuantity}</span>
          <button type="button" data-action="details-quantity-up" aria-label="Increase quantity">+</button>
        </div>
      </div>
      <div class="gm-row">
          <button`
    );

    modal.dataset.quantity = String(initialQuantity);

    modal.innerHTML = `
      <div class="gm-product-details-dialog"
        data-action="keep-product-details-open"
        role="dialog"
        aria-modal="true"
        aria-label="Product details">

        <div class="gm-product-details-header">
          <strong>Product Details</strong>
          <button type="button"
            class="gm-product-details-close"
            data-action="close-product-details"
            aria-label="Close">×</button>
        </div>

        ${cardHTML}
      </div>
    `;

    modal.addEventListener("click", event => {
      if (event.target === modal) closeProductDetails();
    });

    document.body.appendChild(modal);

    // Apply image sizing directly to the modal image so external card styles cannot shrink it.
    const detailImage = modal.querySelector("img.gm-product-main-image");
    if (detailImage) {
      detailImage.style.setProperty("display", "block", "important");
      detailImage.style.setProperty("width", "100%", "important");
      detailImage.style.setProperty("min-width", "0", "important");
      detailImage.style.setProperty("max-width", "100%", "important");
      detailImage.style.setProperty("height", "clamp(160px, 32vh, 280px)", "important");
      detailImage.style.setProperty("max-height", "280px", "important");
      detailImage.style.setProperty("object-fit", "contain", "important");
      detailImage.style.setProperty("object-position", "center center", "important");
      detailImage.style.setProperty("margin", "0 auto 8px", "important");
    }

    const addButton = modal.querySelector('[data-action="add-cart"]');
    if (addButton) addButton.disabled = initialQuantity === 0;
    modal.dataset.previousOverflow = document.body.style.overflow || "";
    document.body.style.overflow = "hidden";
  }

  function closeProductDetails() {
    const modal = document.getElementById("gm-product-details-modal");
    if (!modal) return;

    document.body.style.overflow = modal.dataset.previousOverflow || "";
    modal.remove();
  }

  // -----------------------------------------------------
  // PUBLIC PRODUCT RENDERING
  // -----------------------------------------------------

  function renderPublicProducts() {
    const containers = document.querySelectorAll(
      "#gm-public-products"
    );

    if (!containers.length) return;

    const searchInput =
      document.getElementById("gm-search");

    const search = (
      searchInput?.value || ""
    ).trim().toLowerCase();

    const category = String(
      selectedPublicCategory || "all"
    ).trim().toLowerCase();

    const categoryAliases = {
      "electronics": ["electronic", "electronics"],
      "fashion": ["fashion"],
      "home & living": ["home", "home & living"],
      "sports": ["sport", "sports"]
    };

    const filtered = publicProducts.filter(product => {
      const searchable = [
        product.name,
        product.name_en,
        product.description,
        product.description_en,
        product.category
      ].join(" ").toLowerCase();

      const matchesSearch =
        !search || searchable.includes(search);

      const productCategory = String(
        product.category || ""
      ).trim().toLowerCase();

      const matchesCategory =
        category === "all" ||
        (
          categoryAliases[category] || [category]
        ).includes(productCategory);

      return matchesSearch && matchesCategory;
    });

    let html = "";

    if (!filtered.length) {
      html = `
        <div class="gm-card">
          <p>No products found.</p>
        </div>
      `;
    } else {
      const sellerGroups = new Map();

      filtered.forEach(product => {
        const sellerId = product.seller_id || "unknown";

        if (!sellerGroups.has(sellerId)) {
          sellerGroups.set(sellerId, []);
        }

        sellerGroups.get(sellerId).push(product);
      });

      sellerGroups.forEach(products => {
        const firstProduct = products[0];

        const storeName =
          firstProduct.seller_store_name ||
          "GLOBAL MARKET Store";

        const bannerUrl =
          firstProduct.seller_banner_url || "";

        html += `
          <section class="gm-public-seller-store">

            ${
              bannerUrl
                ? `
                  <div class="gm-public-store-banner">
                    <img
                      src="${escapeHTML(bannerUrl)}"
                      alt="${escapeHTML(storeName)} banner"
                      loading="lazy"
                    >
                  </div>
                `
                : ""
            }

            <h2 class="gm-public-store-name">
              ${escapeHTML(storeName)}
            </h2>

            <div class="gm-public-store-products">
              ${products.map(productGridCard).join("")}
            </div>

          </section>
        `;
      });
    }

    containers.forEach(container => {
      container.innerHTML = html;
    });
  }

  // -----------------------------------------------------
  // PRODUCT IMAGE GALLERY
  // -----------------------------------------------------

  function selectProductImage(button) {
    const productId = button.dataset.productId;
    const imageIndex = safeNumber(
      button.dataset.imageIndex,
      0
    );

    const product = publicProducts.find(
      item => String(item.id) === String(productId)
    );

    if (!product) return;

    const images = getProductImages(product);
    const image = images[imageIndex];

    if (!image) return;

    const card = button.closest(".gm-product-card");

    const mainImage = card?.querySelector(
      ".gm-product-main-image"
    );

    if (mainImage && mainImage.tagName === "IMG") {
      mainImage.src = image;
    }
  }

  function openProductImage(productId, imageIndex = 0) {
    const product = publicProducts.find(
      item => String(item.id) === String(productId)
    );

    if (!product) return;

    gmLightboxImages = getProductImages(product);

    if (!gmLightboxImages.length) return;

    gmLightboxIndex = Math.max(
      0,
      Math.min(
        safeNumber(imageIndex),
        gmLightboxImages.length - 1
      )
    );

    let lightbox = document.getElementById(
      "gm-product-lightbox"
    );

    if (!lightbox) {
      lightbox = document.createElement("div");
      lightbox.id = "gm-product-lightbox";
      lightbox.className = "gm-lightbox";

      lightbox.innerHTML = `
        <button type="button"
          class="gm-lightbox-close"
          data-action="close-lightbox"
          aria-label="Close">×</button>

        <button type="button"
          class="gm-lightbox-prev"
          data-action="previous-lightbox-image"
          aria-label="Previous image">‹</button>

        <img id="gm-lightbox-image" alt="Product image">

        <button type="button"
          class="gm-lightbox-next"
          data-action="next-lightbox-image"
          aria-label="Next image">›</button>
      `;

      document.body.appendChild(lightbox);
    }

    updateLightboxImage();

    lightbox.classList.add("open");
  }

  function updateLightboxImage() {
    const image = document.getElementById(
      "gm-lightbox-image"
    );

    if (!image || !gmLightboxImages.length) return;

    image.src = gmLightboxImages[gmLightboxIndex];
  }

  function closeProductImage() {
    document.getElementById(
      "gm-product-lightbox"
    )?.classList.remove("open");
  }

  function moveLightbox(direction) {
    if (!gmLightboxImages.length) return;

    const total = gmLightboxImages.length;

    gmLightboxIndex =
      (gmLightboxIndex + direction + total) % total;

    updateLightboxImage();
  }

  // =====================================================
  // END OF PART 1
  // PART 2 CONTINUES WITH CART, CHECKOUT AND ORDERS
  // =====================================================

  // =====================================================
  // GLOBAL MARKET — PART 2/5
  // CART, CHECKOUT, STRIPE AND BUYER ORDERS
  // =====================================================

  // -----------------------------------------------------
  // CART HELPERS
  // -----------------------------------------------------

  function getCartItems() {
    const cart = getCart();

    return cart.map(item => {
      const productId = String(item.product_id || "");
      const product = publicProducts.find(
        p => String(p.id) === productId
      );

      if (!product) return null;

      return {
        product_id: productId,
        product,
        size: item.size || null,
        color: item.color || null,
        image_url: getColorImage(product, item.color) || item.image_url || getProductImages(product)[0] || product.image_url || null,
        quantity: Math.max(1, safeNumber(item.quantity, 1)),
        price_eur: getProductPrice(product)
      };
    }).filter(Boolean);
  }

  function calculateCartTotal() {
    return getCartItems().reduce(
      (total, item) =>
        total + item.price_eur * item.quantity,
      0
    );
  }

  function getProductCartQuantity(productId) {
    return getCartItems()
      .filter(item =>
        String(item.product_id) === String(productId)
      )
      .reduce(
        (total, item) => total + item.quantity,
        0
      );
  }

  // -----------------------------------------------------
  // PRODUCT SIZE SELECTION
  // -----------------------------------------------------

  function selectProductSize(button) {
    const productId = button.dataset.productId;
    const size = button.dataset.size;

    const product = publicProducts.find(
      item => String(item.id) === String(productId)
    );
    const allowedSizes = product ? getProductSizes(product) : [];

    if (!productId || !allowedSizes.includes(size)) {
      return;
    }

    selectedProductSizes[productId] = size;

    const card = button.closest(".gm-product-card");

    card?.querySelectorAll(
      "[data-action='select-product-size']"
    ).forEach(item => {
      const active = item.dataset.size === size;

      item.classList.toggle("active", active);
      item.setAttribute(
        "aria-pressed",
        active ? "true" : "false"
      );
    });
  }

// -----------------------------------------------------
// PRODUCT COLOR SELECTION
// -----------------------------------------------------

function selectProductColor(button) {
  const productId = button.dataset.productId;
  const color = button.dataset.color;

  if (!productId || !color) return;

  const product = publicProducts.find(
    item => String(item.id) === String(productId)
  );

  if (!product || !Array.isArray(product.colors)) return;

  // Support both old colors and AI colors with HEX
  const availableColors = product.colors.map(raw => {
    const value = String(raw).trim();
    const separator = value.lastIndexOf("|");

    return separator >= 0
      ? value.slice(0, separator).trim()
      : value;
  });

  const matchedColor = availableColors.find(
    item => item.toLowerCase() === color.toLowerCase()
  );

  if (!matchedColor) return;

  // Save selected product color and its matching image.
  selectedProductColors[productId] = matchedColor;

  const card = button.closest(".gm-product-card");

  if (!card) return;

  const mainImage = card.querySelector(".gm-product-main-image");
  if (mainImage && mainImage.tagName === "IMG") {
    mainImage.src = getColorImage(product, matchedColor) || getProductImages(product)[0] || product.image_url || "";
  }

  // Update selected color buttons
  card.querySelectorAll(
    "[data-action='select-product-color']"
  ).forEach(item => {
    const active =
      item.dataset.color.toLowerCase() ===
      matchedColor.toLowerCase();

    item.classList.toggle("active", active);

    item.setAttribute(
      "aria-pressed",
      active ? "true" : "false"
    );
  });
}

  
// -----------------------------------------------------
// ADD TO CART
// -----------------------------------------------------

async function shareProduct(productId) {
  const product = publicProducts.find(
    item => String(item.id) === String(productId)
  );

  if (!product) {
    showMessage("Product is no longer available.", "error");
    return;
  }

  const shareUrl = new URL("/api/share-product", window.location.origin);
  shareUrl.searchParams.set("id", String(product.id));
  const title = product.name || product.name_en || "GLOBAL MARKET product";
  const price = money(getProductPrice(product));
  const shareText = `${title} — ${price}`;

  try {
    if (navigator.share) {
      await navigator.share({
        title,
        text: shareText,
        url: shareUrl.toString()
      });
      return;
    }

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl.toString());
      showMessage("Product link copied. You can share it on Facebook, TikTok or WhatsApp.", "success");
      return;
    }

    window.prompt("Copy this product link:", shareUrl.toString());
  } catch (error) {
    if (error?.name !== "AbortError") {
      console.error("GLOBAL MARKET product share error:", error);
      showMessage("Could not share this product. Please try again.", "error");
    }
  }
}

// -----------------------------------------------------
// ADD TO CART
// -----------------------------------------------------

function addToCart(productId, requestedQuantity = 1) {
  const product = publicProducts.find(
    item => String(item.id) === String(productId)
  );

  if (!product) {
    showMessage("Product is no longer available.", "error");
    return;
  }

  const stock = safeNumber(product.stock);
  requestedQuantity = Math.max(1, Math.floor(safeNumber(requestedQuantity, 1)));

  if (stock <= 0) {
    showMessage("This product is out of stock.", "error");
    return;
  }

  let size = null;

  const availableSizes = getProductSizes(product);

  if (availableSizes.length) {
    size = selectedProductSizes[productId];

    if (!size || !availableSizes.includes(size)) {
      showMessage(
        isShoeProduct(product)
          ? "Please select a shoe size (EU) before adding this product."
          : "Please select a clothing size before adding this product.",
        "error"
      );
      return;
    }
  }

  // Read available colors (old and AI formats)
  const availableColors = Array.isArray(product.colors)
    ? product.colors.map(raw => {
        const value = String(raw).trim();
        const separator = value.lastIndexOf("|");

        return separator >= 0
          ? value.slice(0, separator).trim()
          : value;
      })
    : [];

  let color = null;

  if (availableColors.length) {
    color = selectedProductColors[productId];

    const matchedColor = availableColors.find(
      item =>
        item.toLowerCase() === String(color || "").toLowerCase()
    );

    if (!matchedColor) {
      showMessage(
        "Please select a color before adding this product.",
        "error"
      );
      return;
    }

    color = matchedColor;
  }

  const selectedImageUrl = getColorImage(product, color) || getProductImages(product)[0] || product.image_url || null;

  const cart = getCart();

  const existingQuantity = cart
    .filter(item =>
      String(item.product_id) === String(productId)
    )
    .reduce(
      (total, item) =>
        total + safeNumber(item.quantity),
      0
    );

  if (existingQuantity + requestedQuantity > stock) {
    showMessage(
      "You cannot add more than the available stock.",
      "error"
    );
    return;
  }

  const existing = cart.find(item =>
    String(item.product_id) === String(productId) &&
    String(item.size || "") === String(size || "") &&
    String(item.color || "") === String(color || "")
  );

  if (existing) {
    existing.quantity =
      safeNumber(existing.quantity, 1) + requestedQuantity;
    existing.image_url = selectedImageUrl;
  } else {
    cart.push({
      product_id: String(productId),
      size,
      color,
      image_url: selectedImageUrl,
      quantity: requestedQuantity
    });
  }

  saveCart(cart);
  renderCart();

  // Automatically open the cart after a successful Add to Cart action.
  gmCartOpen = true;
  renderFloatingCartButton();

  showMessage("Product added to cart.", "success");
  closeProductDetails();
}

  // -----------------------------------------------------
  // REMOVE CART ITEM
  // -----------------------------------------------------

  function removeFromCart(cartKey) {
    const cart = getCart();

    const index = safeNumber(cartKey, -1);

    if (index < 0 || index >= cart.length) return;

    cart.splice(index, 1);

    saveCart(cart);
    renderCart();
    renderFloatingCartButton();
  }

  // -----------------------------------------------------
  // CHANGE CART QUANTITY
  // -----------------------------------------------------

  function changeCartQuantity(cartIndex, change) {
    const cart = getCart();
    const index = safeNumber(cartIndex, -1);

    if (index < 0 || index >= cart.length) return;

    const item = cart[index];

    const product = publicProducts.find(
      p => String(p.id) === String(item.product_id)
    );

    if (!product) {
      cart.splice(index, 1);
      saveCart(cart);
      renderCart();
      renderFloatingCartButton();
      return;
    }

    const currentQuantity = safeNumber(item.quantity, 1);
    const nextQuantity = currentQuantity + safeNumber(change);

    const otherQuantity = cart
      .filter((cartItem, i) =>
        i !== index &&
        String(cartItem.product_id) === String(item.product_id)
      )
      .reduce(
        (total, cartItem) =>
          total + safeNumber(cartItem.quantity),
        0
      );

    if (nextQuantity < 1) {
      cart.splice(index, 1);
    } else if (
      nextQuantity + otherQuantity >
      safeNumber(product.stock)
    ) {
      showMessage(
        "Available stock limit reached.",
        "error"
      );
      return;
    } else {
      item.quantity = nextQuantity;
    }

    saveCart(cart);
    renderCart();
    renderFloatingCartButton();
  }

  // -----------------------------------------------------
  // CART PANEL
  // -----------------------------------------------------

  function renderCart() {
    const panel = document.getElementById("gm-cart-panel");

    if (!panel) return;

    const items = getCartItems();

    const cartHTML = items.length
      ? items.map((item, index) => {
          const product = item.product || item;

       const image =
  getColorImage(product, item.color) ||
  item.image_url ||
  product.image_urls?.[0] ||
  product.image_url ||
  "";

          return `
            <article class="gm-cart-item">

              <div class="gm-cart-item-layout">

                ${
                  image
                    ? `
                      <img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(product.name || item.name || "Product")}"
                        class="gm-cart-product-image"
                        loading="lazy"
                      >
                    `
                    : `
                      <div class="gm-cart-product-image gm-cart-no-image">
                        No image
                      </div>
                    `
                }

                <div class="gm-cart-product-details">

                  <div class="gm-row">
                    <strong>
                      ${escapeHTML(product.name || item.name || "Product")}
                    </strong>

                    <button
                      type="button"
                      data-action="remove-cart-item"
                      data-cart-index="${index}">
                      Remove
                    </button>
                  </div>

                  ${
                    item.size
                      ? `<p>Size: ${escapeHTML(item.size)}</p>`
                      : ""
                  }

                  ${
                    item.color
                      ? `<p>Color: ${escapeHTML(item.color)}</p>`
                      : ""
                  }

                  <p>
                    ${money(item.price_eur)}
                    × ${item.quantity}
                  </p>

                  <div class="gm-row">
                    <button
                      type="button"
                      data-action="change-cart-quantity"
                      data-cart-index="${index}"
                      data-change="-1">
                      −
                    </button>

                    <strong>${item.quantity}</strong>

                    <button
                      type="button"
                      data-action="change-cart-quantity"
                      data-cart-index="${index}"
                      data-change="1">
                      +
                    </button>
                  </div>

                  <p>
                    Subtotal:
                    <strong>
                      ${money(item.price_eur * item.quantity)}
                    </strong>
                  </p>

                </div>
              </div>

            </article>
          `;
        }).join("")
      : `<p>Your cart is empty.</p>`;

    const existingCheckout = panel.querySelector(
      "#gm-checkout-container"
    );

    panel.innerHTML = `
      <div class="gm-row">
        <h3>Your Shopping Cart</h3>

        <button
          type="button"
          data-action="close-cart">
          Close
        </button>
      </div>

      <div id="gm-cart-items">
        ${cartHTML}
      </div>

      <div class="gm-cart-total">
        <strong>Total: ${money(calculateCartTotal())}</strong>
      </div>

      ${
        items.length
          ? `
            <button
              type="button"
              class="gm-button"
              data-action="checkout">
              Proceed to Checkout
            </button>
          `
          : ""
      }

      <div id="gm-checkout-container">
        ${existingCheckout?.innerHTML || ""}
      </div>
    `;
  }

  // -----------------------------------------------------
  // FLOATING CART BUTTON
  // -----------------------------------------------------

  function renderFloatingCartButton() {
    let button = document.getElementById(
      "gm-floating-cart-button"
    );

    if (!button) {
      button = document.createElement("button");
      button.id = "gm-floating-cart-button";
      button.type = "button";
      button.className = "gm-floating-cart-button";

      document.body.appendChild(button);
    }

    // Always preserve the cart click action.
    button.dataset.action = "toggle-cart";

    button.style.cssText = `
      position:fixed;
      right:16px;
      bottom:18px;
      z-index:9990;
      width:68px;
      height:68px;
      padding:0;
      border:0;
      border-radius:50%;
      background:#147d62;
      box-shadow:0 4px 16px rgba(0,0,0,.24);
      display:flex;
      align-items:center;
      justify-content:center;
      cursor:pointer;
      overflow:visible;
      -webkit-tap-highlight-color:transparent;
    `;

    // Reset any old drag position so the cart is always visible.
    button.style.position = "fixed";
    button.style.left = "auto";
    button.style.top = "auto";
    button.style.right = "16px";
    button.style.bottom = "18px";
    button.style.touchAction = "auto";

    try {
      localStorage.removeItem("gm_floating_cart_position");
    } catch (error) {
      // Ignore unavailable local storage.
    }

    const count = getCartItems().reduce(
      (total, item) => total + item.quantity,
      0
    );

    // Keep the cart fully inside the visible screen on every render.
    if (button.style.left && button.style.left !== "auto") {
      const currentRect = button.getBoundingClientRect();
      const safePosition = clampCartPosition(currentRect.left, currentRect.top);
      button.style.left = safePosition.left + "px";
      button.style.top = safePosition.top + "px";
      button.style.right = "auto";
      button.style.bottom = "auto";
    }

    button.setAttribute("aria-label", `Shopping cart, ${count} items`);

    button.innerHTML = `
      <svg
        viewBox="0 0 24 24"
        style="width:34px;height:34px;display:block;pointer-events:none;"
        aria-hidden="true"
      >
        <path
          d="M2.5 3.5h2.2l2.1 11.1a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 1.9-1.4l2-7.3H6"
          fill="none"
          stroke="#ffffff"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle cx="9.5" cy="20" r="1.5" fill="#ffffff"/>
        <circle cx="18" cy="20" r="1.5" fill="#ffffff"/>
      </svg>

      <span style="
        position:absolute;
        top:-7px;
        left:50%;
        transform:translateX(-50%);
        min-width:23px;
        height:23px;
        padding:0 5px;
        box-sizing:border-box;
        display:flex;
        align-items:center;
        justify-content:center;
        background:#e53935;
        color:#ffffff;
        border:2px solid #ffffff;
        border-radius:50px;
        font-size:12px;
        line-height:1;
        font-weight:900;
        text-align:center;
        z-index:4;
        pointer-events:none;
      ">${count}</span>
    `;

    let panel = document.getElementById("gm-cart-panel");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "gm-cart-panel";

      panel.style.cssText = `
        display: none;
        position: fixed;
        right: 12px;
        bottom: 78px;
        z-index: 9989;
        width: min(420px, calc(100vw - 24px));
        max-height: 75vh;
        overflow-y: auto;
        padding: 16px;
        background: #ffffff;
        border: 1px solid #dce7e1;
        border-radius: 15px;
        box-shadow: 0 10px 35px rgba(0,0,0,.2);
      `;

      document.body.appendChild(panel);
    }

    renderCart();

    panel.style.display = gmCartOpen ? "block" : "none";
  }

 
  // -----------------------------------------------------
  // TOGGLE CART
  // -----------------------------------------------------

  function toggleCart() {
    gmCartOpen = !gmCartOpen;

    renderFloatingCartButton();

    if (gmCartOpen) {
      document.getElementById("gm-cart-panel")?.scrollTo({
        top: 0,
        behavior: "smooth"
      });
    }
  }

  // -----------------------------------------------------
  // CHECKOUT FORM
  // -----------------------------------------------------

  function checkout() {
    const items = getCartItems();

    if (!items.length) {
      showMessage("Your cart is empty.", "error");
      return;
    }

    const panel = document.getElementById("gm-cart-panel");

    if (!panel) {
      showMessage("Cart panel is unavailable.", "error");
      return;
    }

    const container = panel.querySelector(
      "#gm-checkout-container"
    );

    if (!container) return;

    const buyerEmail = currentUser?.email || "";

    container.innerHTML = `
      <hr>

      <h3>Delivery Details</h3>

      <form id="gm-checkout-form">

        <label>Email Address *</label>
        <input
          name="buyer_email"
          type="email"
          value="${escapeHTML(buyerEmail)}"
          required
          maxlength="254"
          autocomplete="email">

        <label>Recipient Name *</label>
        <input
          name="recipient_name"
          required
          value="${escapeHTML(currentProfile?.full_name || "")}"
          autocomplete="name">

        <label>Phone Number *</label>
        <input
          name="phone"
          type="tel"
          required
          autocomplete="tel">

        <label>Address Line 1 *</label>
        <input
          name="address_line1"
          required
          autocomplete="address-line1">

        <label>Address Line 2</label>
        <input
          name="address_line2"
          autocomplete="address-line2">

        <label>City *</label>
        <input
          name="city"
          required
          autocomplete="address-level2">

        <label>Postal Code *</label>
        <input
          name="postal_code"
          required
          autocomplete="postal-code">

        <select
          name="country"
          required
          autocomplete="country-name">
          <option value="">Select Country</option>
          <option value="France">France</option>
          <option value="Germany">Germany</option>
          <option value="Hungary">Hungary</option>
          <option value="Austria">Austria</option>
          <option value="Belgium">Belgium</option>
          <option value="Netherlands">Netherlands</option>
          <option value="Luxembourg">Luxembourg</option>
          <option value="Spain">Spain</option>
          <option value="Italy">Italy</option>
          <option value="Portugal">Portugal</option>
          <option value="Ireland">Ireland</option>
          <option value="United Kingdom">United Kingdom</option>
          <option value="Switzerland">Switzerland</option>
          <option value="Poland">Poland</option>
          <option value="Czechia">Czechia</option>
          <option value="Slovakia">Slovakia</option>
          <option value="Romania">Romania</option>
          <option value="Bulgaria">Bulgaria</option>
          <option value="Greece">Greece</option>
          <option value="Croatia">Croatia</option>
          <option value="Slovenia">Slovenia</option>
          <option value="Denmark">Denmark</option>
          <option value="Sweden">Sweden</option>
          <option value="Norway">Norway</option>
          <option value="Finland">Finland</option>
          <option value="Estonia">Estonia</option>
          <option value="Latvia">Latvia</option>
          <option value="Lithuania">Lithuania</option>
          <option value="United States">United States</option>
          <option value="Canada">Canada</option>
          <option value="Australia">Australia</option>
          <option value="New Zealand">New Zealand</option>
          <option value="Turkey">Turkey</option>
          <option value="United Arab Emirates">United Arab Emirates</option>
          <option value="Saudi Arabia">Saudi Arabia</option>
          <option value="Qatar">Qatar</option>
          <option value="Japan">Japan</option>
          <option value="South Korea">South Korea</option>
          <option value="China">China</option>
          <option value="India">India</option>
          <option value="Pakistan">Pakistan</option>
          <option value="Bangladesh">Bangladesh</option>
          <option value="Morocco">Morocco</option>
          <option value="Algeria">Algeria</option>
          <option value="Tunisia">Tunisia</option>
          <option value="Egypt">Egypt</option>
          <option value="South Africa">South Africa</option>
          <option value="Brazil">Brazil</option>
          <option value="Mexico">Mexico</option>
          <option value="Argentina">Argentina</option>
        </select>

        <label>Delivery Notes</label>
        <textarea name="delivery_notes"></textarea>

        <p>
          Order total:
          <strong>${money(calculateCartTotal())}</strong>
        </p>

        <button
          type="submit"
          class="gm-button">
          Continue to Secure Payment
        </button>

        <button
          type="button"
          data-action="cancel-checkout">
          Cancel
        </button>

      </form>
    `;

    gmCartOpen = true;
    panel.style.display = "block";

    container.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  }

  
  // -----------------------------------------------------
  // SUBMIT CHECKOUT
  // -----------------------------------------------------

  async function submitCheckout(form) {
    const formData = new FormData(form);

    const buyerEmail = String(
      formData.get("buyer_email") || ""
    ).trim().toLowerCase();

    if (
      !buyerEmail ||
      buyerEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)
    ) {
      showMessage(
        "Please enter a valid email address.",
        "error"
      );
      return;
    }

    const delivery = {
      recipient_name: String(
        formData.get("recipient_name") || ""
      ).trim(),

      phone: String(
        formData.get("phone") || ""
      ).trim(),

      address_line1: String(
        formData.get("address_line1") || ""
      ).trim(),

      address_line2: String(
        formData.get("address_line2") || ""
      ).trim(),

      city: String(
        formData.get("city") || ""
      ).trim(),

      postal_code: String(
        formData.get("postal_code") || ""
      ).trim(),

      country: String(
        formData.get("country") || ""
      ).trim(),

      delivery_notes: String(
        formData.get("delivery_notes") || ""
      ).trim()
    };

    const requiredFields = [
      delivery.recipient_name,
      delivery.phone,
      delivery.address_line1,
      delivery.city,
      delivery.postal_code,
      delivery.country
    ];

    if (requiredFields.some(value => !value)) {
      showMessage(
        "Please complete all required delivery fields.",
        "error"
      );
      return;
    }

    const items = getCartItems();

    if (!items.length) {
      showMessage("Your cart is empty.", "error");
      return;
    }

    // Recheck stock before creating the order.
    for (const item of items) {
      if (
        item.quantity >
        safeNumber(item.product.stock)
      ) {
        showMessage(
          `Insufficient stock for ${item.product.name}.`,
          "error"
        );
        return;
      }
    }

    const orderItems = items.map(item => ({
  product_id: item.product_id,
  quantity: item.quantity,
  ...(item.size ? { size: item.size } : {}),
  ...(item.color ? { color: item.color } : {})
}));

    const orderSignature = JSON.stringify({
      items: orderItems,
      delivery,
      buyer_email: buyerEmail
    });

    const submitButton = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(
      submitButton,
      true,
      "Preparing secure payment..."
    );

    try {
      let orderId = null;
      let guestToken = null;

      // Read existing pending order.
      let pending = null;

      try {
        pending = JSON.parse(
          localStorage.getItem(PENDING_ORDER_KEY) || "null"
        );
      } catch {
        pending = null;
      }

      // -------------------------------------------------
      // REGISTERED CUSTOMER CHECKOUT
      // -------------------------------------------------

      if (currentUser) {
        if (
          pending &&
          pending.guest !== true &&
          pending.user_id === currentUser.id &&
          pending.order_id
        ) {
          const {
            data: oldOrder,
            error: oldOrderError
          } = await supabase
            .from("orders")
            .select("id,status,paid_at,expires_at")
            .eq("id", pending.order_id)
            .eq("user_id", currentUser.id)
            .maybeSingle();

          if (!oldOrderError && oldOrder) {
            const expired =
              oldOrder.expires_at &&
              new Date(oldOrder.expires_at).getTime() < Date.now();

            if (
              !oldOrder.paid_at &&
              !expired &&
              oldOrder.status === "pending"
            ) {
              orderId = oldOrder.id;
            }
          }
        }

        if (!orderId) {
          const {
            data: createdOrder,
            error: createError
          } = await supabase.rpc("gm_create_order", {
            p_items: orderItems,
            p_delivery: delivery
          });

          if (createError) throw createError;

          if (typeof createdOrder === "string") {
            orderId = createdOrder;
          } else {
            orderId =
              createdOrder?.order_id ||
              createdOrder?.id ||
              createdOrder?.[0]?.order_id ||
              createdOrder?.[0]?.id;
          }

          if (!orderId) {
            throw new Error(
              "Order was created but its ID was not returned."
            );
          }
        }

        localStorage.setItem(
          PENDING_ORDER_KEY,
          JSON.stringify({
            order_id: orderId,
            user_id: currentUser.id,
            created_at: new Date().toISOString()
          })
        );
      }

      // -------------------------------------------------
      // GUEST CUSTOMER CHECKOUT
      // -------------------------------------------------

      else {
        const GUEST_CHECKOUT_KEY =
          "global_market_guest_checkout";

        let savedGuest = null;

        try {
          savedGuest = JSON.parse(
            sessionStorage.getItem(GUEST_CHECKOUT_KEY) || "null"
          );
        } catch {
          savedGuest = null;
        }

        const canReuseGuestOrder =
          pending &&
          pending.guest === true &&
          pending.order_id &&
          pending.order_signature === orderSignature &&
          savedGuest &&
          savedGuest.order_id === pending.order_id &&
          typeof savedGuest.guest_token === "string" &&
          savedGuest.guest_token.length > 0;

        if (canReuseGuestOrder) {
          orderId = pending.order_id;
          guestToken = savedGuest.guest_token;
        } else {
          const {
            data: guestData,
            error: guestError
          } = await supabase.functions.invoke(
            "create-guest-order",
            {
              body: {
                buyer_email: buyerEmail,
                delivery,
                items: orderItems
              }
            }
          );

          if (guestError) throw guestError;

          if (
            !guestData?.success ||
            !guestData?.order_id ||
            !guestData?.guest_token
          ) {
            throw new Error(
              "Guest order could not be created."
            );
          }

          orderId = guestData.order_id;
          guestToken = guestData.guest_token;

          // Keep the secret token in this browser tab only.
          sessionStorage.setItem(
            GUEST_CHECKOUT_KEY,
            JSON.stringify({
              order_id: orderId,
              guest_token: guestToken
            })
          );

          localStorage.setItem(
            PENDING_ORDER_KEY,
            JSON.stringify({
              guest: true,
              order_id: orderId,
              order_signature: orderSignature,
              created_at: new Date().toISOString()
            })
          );
        }
      }

      // -------------------------------------------------
      // CREATE STRIPE CHECKOUT SESSION
      // -------------------------------------------------

      const checkoutBody = {
        order_id: orderId
      };

      if (!currentUser) {
        checkoutBody.guest_token = guestToken;
      }

      const {
        data: checkoutData,
        error: checkoutError
      } = await supabase.functions.invoke(
        "create-checkout-session",
        {
          body: checkoutBody
        }
      );

      if (checkoutError) throw checkoutError;

      const checkoutUrl =
        checkoutData?.url ||
        checkoutData?.checkout_url;

      if (
        !checkoutUrl ||
        !/^https:\/\//i.test(checkoutUrl)
      ) {
        throw new Error(
          "Secure payment URL was not returned."
        );
      }

      window.location.assign(checkoutUrl);

    } catch (error) {
      console.error(
        "GLOBAL MARKET checkout error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );

      setButtonLoading(submitButton, false);
    }
  }

  // -----------------------------------------------------
  // BUYER ORDER HISTORY
  // -----------------------------------------------------

  async function loadMyOrders() {
    const container = document.getElementById(
      "gm-my-orders"
    );

    if (!container || !currentUser) return;

    container.innerHTML = `
      <p>Loading your orders...</p>
    `;

    try {
      const { data: orders, error } = await supabase
        .from("orders")
        .select("*")
        .eq("buyer_id", currentUser.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      currentOrders = orders || [];

      if (!currentOrders.length) {
        container.innerHTML = `
          <div class="gm-card">
            <p>You have no orders yet.</p>
          </div>
        `;
        return;
      }

      const orderIds = currentOrders.map(order => order.id);

      const { data: orderItems, error: itemsError } =
        await supabase
          .from("order_items")
          .select("*")
          .in("order_id", orderIds);

      if (itemsError) throw itemsError;

      const productIds = [
        ...new Set(
          (orderItems || [])
            .map(item => item.product_id)
            .filter(Boolean)
        )
      ];

      let productMap = {};

      if (productIds.length) {
        const { data: products, error: productsError } =
          await supabase
            .from("products")
            .select("id,name,name_en")
            .in("id", productIds);

        if (productsError) throw productsError;

        (products || []).forEach(product => {
          productMap[product.id] =
            product.name_en ||
            product.name ||
            "Product";
        });
      }

      let existingReviews = [];

      try {
        const { data: reviews } = await supabase
          .from("product_reviews")
          .select("id,order_id,product_id,rating,comment,moderation_status,seller_reply")
          .eq("buyer_id", currentUser.id)
          .in("order_id", orderIds);

        existingReviews = reviews || [];
      } catch (reviewError) {
        console.warn(
          "Could not load buyer reviews:",
          reviewError
        );
      }

      container.innerHTML = currentOrders.map(order => {
        const items = (orderItems || []).filter(
          item => String(item.order_id) === String(order.id)
        );

        const orderReviews = existingReviews.filter(
          review => String(review.order_id) === String(order.id)
        );

        const canReview =
          order.status === "delivered" &&
          Boolean(order.paid_at);

        return `
          <article class="gm-card gm-order-card">

            <div class="gm-row">
              <strong>
                Order #${escapeHTML(String(order.id).slice(0, 8))}
              </strong>

              <span class="gm-status">
                ${escapeHTML(order.status || "pending")}
              </span>
            </div>

            <p>
              Date:
              ${order.created_at
                ? escapeHTML(
                    new Date(order.created_at).toLocaleString()
                  )
                : "—"}
            </p>

            <p>
              Total:
              <strong>
                ${money(order.total)}
              </strong>
            </p>

            <h4>Items</h4>

            ${
              items.length
                ? items.map(item => {
                    const review = orderReviews.find(
                      entry =>
                        String(entry.product_id) ===
                        String(item.product_id)
                    );

                    return `
                      <div class="gm-order-item">
                        <p>
                          ${escapeHTML(
                            productMap[item.product_id] || "Product"
                          )}
                          × ${safeNumber(item.quantity, 1)}
                        </p>

                        ${
                          item.size
                            ? `<p>Size: ${escapeHTML(item.size)}</p>`
                            : ""
                        }
                                                ${
                          item.color
                            ? `<p>Color: ${escapeHTML(item.color)}</p>`
                            : ""
                        }

                        ${
                          review
                            ? `
                              <div class="gm-review">
                                <p>
                                  Your rating:
                                  ${"★".repeat(
                                    Math.max(
                                      0,
                                      Math.min(
                                        5,
                                        safeNumber(review.rating)
                                      )
                                    )
                                  )}
                                </p>

                                <p>
                                  ${escapeHTML(review.comment || "")}
                                </p>

                                ${
                                  review.seller_reply
                                    ? `
                                      <p>
                                        Seller reply:
                                        ${escapeHTML(review.seller_reply)}
                                      </p>
                                    `
                                    : ""
                                }

                                <small>
                                  ${escapeHTML(
                                    review.moderation_status || "pending"
                                  )}
                                </small>
                              </div>
                            `
                            : canReview
                              ? `
                                <form
                                  class="gm-review-form"
                                  data-order-id="${escapeHTML(order.id)}"
                                  data-product-id="${escapeHTML(item.product_id)}">

                                  <label>Rating</label>

                                  <select name="rating" required>
                                    <option value="">Select rating</option>
                                    <option value="5">5 — Excellent</option>
                                    <option value="4">4 — Very good</option>
                                    <option value="3">3 — Good</option>
                                    <option value="2">2 — Fair</option>
                                    <option value="1">1 — Poor</option>
                                  </select>

                                  <label>Your Review</label>

                                  <textarea
                                    name="comment"
                                    required
                                    maxlength="2000"
                                    placeholder="Write your review..."></textarea>

                                  <button type="submit">
                                    Submit Review
                                  </button>
                                </form>
                              `
                              : ""
                        }
                      </div>
                    `;
                  }).join("")
                : "<p>Order items are unavailable.</p>"
            }

            <h4>Delivery Address</h4>

            <p>
              ${escapeHTML(order.recipient_name || "")}
            </p>

            <p>
              ${escapeHTML(order.address_line1 || "")}
              ${escapeHTML(order.address_line2 || "")}
            </p>

            <p>
              ${escapeHTML(order.city || "")},
              ${escapeHTML(order.postal_code || "")}
            </p>

            <p>${escapeHTML(order.country || "")}</p>

            <p>
              Phone:
              ${escapeHTML(order.phone || "")}
            </p>

            ${
              order.delivery_notes
                ? `
                  <p>
                    Delivery notes:
                    ${escapeHTML(order.delivery_notes)}
                  </p>
                `
                : ""
            }

          </article>
        `;
      }).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET buyer orders error:",
        error
      );

      container.innerHTML = `
        <div class="gm-card">
          <p>Unable to load your orders.</p>
          <button
            type="button"
            data-action="reload-orders">
            Try Again
          </button>
        </div>
      `;
    }
  }

  // =====================================================
  // END OF PART 2
  // PART 3 CONTINUES WITH AUTHENTICATION,
  // BUYER DASHBOARD AND PRODUCT REVIEWS
  // =====================================================

  // =====================================================
  // GLOBAL MARKET — PART 3/5
  // AUTHENTICATION, PROFILES, BUYER DASHBOARD AND REVIEWS
  // =====================================================

  // -----------------------------------------------------
  // ACCOUNT PAGE VISIBILITY
  // -----------------------------------------------------

  function setAccountPageVisibility(active) {
    document.body.classList.toggle(
      "gm-account-active",
      active
    );

    // Keep the public storefront completely separate from account screens.
    const publicHome = document.querySelector(".gm-public-home");
    const publicFooter = document.querySelector("body > footer");

    if (publicHome) {
      if (active) {
        publicHome.style.setProperty("display", "none", "important");
      } else {
        publicHome.style.removeProperty("display");
      }
    }

    if (publicFooter) {
      if (active) {
        publicFooter.style.setProperty("display", "none", "important");
      } else {
        publicFooter.style.removeProperty("display");
      }
    }
  }

  // -----------------------------------------------------
  // AUTH SCREEN
  // -----------------------------------------------------

  function authScreen() {

    setAccountPageVisibility(true);

    document.getElementById("gm-seller-top-menu")?.remove();
    document.getElementById("gm-buyer-top-menu")?.remove();

    closeFloatingPanels();

    app.innerHTML = `
      ${header("Welcome to GLOBAL MARKET")}

      <section class="gm-login-page">
        <div class="gm-login-card">

          <div class="gm-login-heading">
            <p class="gm-login-eyebrow">SMART GLOBAL MARKETPLACE</p>
            <h2>Sign In</h2>
            <p>Welcome back. Sign in to your account.</p>
          </div>

          <form id="gm-login-form" class="gm-login-form">

            <label for="gm-login-email">
              Email
              <input
                id="gm-login-email"
                type="email"
                name="email"
                placeholder="Enter your email"
                required
                autocomplete="email">
            </label>

            <label for="gm-login-password">
              Password
              <input
                id="gm-login-password"
                type="password"
                name="password"
                placeholder="Enter your password"
                required
                autocomplete="current-password">
            </label>

            <button type="submit" class="gm-login-submit">
              Sign In
            </button>
          </form>

          <div class="gm-login-links">

            <button type="button" data-action="show-register">
              Create an Account
            </button>

            <button type="button" data-action="show-password-reset">
              Forgot Password?
            </button>

          </div>
        </div>
      </section>
    `;
  }

  // -----------------------------------------------------
  // REGISTRATION SCREEN
  // -----------------------------------------------------

  function registerScreen() {
    setAccountPageVisibility(true);
    app.innerHTML = `
      ${header("Create Your Account")}

      <section class="gm-panel gm-register-panel">
        <button
          type="button"
          class="gm-register-close"
          data-action="show-login"
          aria-label="Close registration"
          title="Back to Sign In">×</button>
        <h2>Register</h2>

        <form id="gm-register-form" class="gm-register-form">

          <div class="gm-register-field">
            <label for="gm-register-name">Full Name</label>
            <input
              id="gm-register-name"
              type="text"
              name="full_name"
              placeholder="Enter your full name"
              required
              maxlength="120"
              autocomplete="name">
          </div>

          <div class="gm-register-field">
            <label for="gm-register-email">Email</label>
            <input
              id="gm-register-email"
              type="email"
              name="email"
              placeholder="Enter your email"
              required
              autocomplete="email">
          </div>

          <div class="gm-register-field">
            <label for="gm-register-password">Password</label>
            <input
              id="gm-register-password"
              type="password"
              name="password"
              placeholder="At least 8 characters"
              required
              minlength="8"
              autocomplete="new-password">
          </div>

          <button type="submit" class="gm-button">
            Create Account
          </button>
        </form>

        <button
          type="button"
          data-action="show-login">
          Back to Sign In
        </button>
      </section>
    `;
  }


  // -----------------------------------------------------
  // PASSWORD RESET SCREEN
  // -----------------------------------------------------

  function passwordResetScreen() {
    setAccountPageVisibility(true);
    app.innerHTML = `
      ${header("Reset Password")}

      <section class="gm-panel gm-reset-panel">
        <h2>Forgot your password?</h2>

        <p class="gm-reset-description">
          Enter your email address and we will send
          you a password reset link.
        </p>

        <form
          id="gm-password-reset-form"
          class="gm-reset-form">

          <div class="gm-reset-field">
            <label for="gm-reset-email">Email</label>

            <input
              id="gm-reset-email"
              type="email"
              name="email"
              placeholder="Enter your email"
              required
              autocomplete="email">
          </div>

          <button type="submit" class="gm-button">
            Send Reset Link
          </button>
        </form>

        <button
          type="button"
          data-action="show-login">
          Back to Sign In
        </button>
      </section>
    `;
  }

// -----------------------------------------------------
// PASSWORD RECOVERY SCREEN
// -----------------------------------------------------

function recoveryScreen() {
  recoveryMode = true;

  app.innerHTML = `
    ${header("Choose a New Password")}

    <section class="gm-panel gm-recovery-panel">
      <h2>Update Password</h2>

      <form id="gm-recovery-form" class="gm-recovery-form">

        <div class="gm-recovery-field">
          <label for="gm-new-password">New Password</label>
          <input
            id="gm-new-password"
            type="password"
            name="password"
            placeholder="Enter your new password"
            required
            minlength="8"
            autocomplete="new-password">
        </div>

        <div class="gm-recovery-field">
          <label for="gm-confirm-password">Confirm New Password</label>
          <input
            id="gm-confirm-password"
            type="password"
            name="confirm_password"
            placeholder="Confirm your new password"
            required
            minlength="8"
            autocomplete="new-password">
        </div>

        <button type="submit" class="gm-button">
          Save New Password
        </button>
      </form>
    </section>
  `;
}

  // -----------------------------------------------------
  // SIGN IN
  // -----------------------------------------------------

  async function signIn(form) {
    const data = new FormData(form);

    const email = String(
      data.get("email") || ""
    ).trim();

    const password = String(
      data.get("password") || ""
    );

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Signing in...");

    try {
      const { data: result, error } =
        await supabase.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      currentUser = result.user || null;

      showMessage(
        "You are signed in successfully.",
        "success"
      );

      await loadDashboard();

    } catch (error) {
      console.error("GLOBAL MARKET sign-in error:", error);

      showMessage(
        getErrorMessage(error),
        "error"
      );

      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // REGISTER ACCOUNT
  // -----------------------------------------------------

  async function registerAccount(form) {
    const data = new FormData(form);

    const fullName = String(
      data.get("full_name") || ""
    ).trim();

    const email = String(
      data.get("email") || ""
    ).trim();

    const password = String(
      data.get("password") || ""
    );

    if (!fullName || !email || password.length < 8) {
      showMessage(
        "Please complete all fields. Password must contain at least 8 characters.",
        "error"
      );
      return;
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Creating account...");

    try {
      const { data: result, error } =
        await supabase.auth.signUp({
          email,
          password,
          options: {
  data: {
    full_name: fullName,
    ...(sellerSignupMode
      ? { registration_type: "seller" }
      : {})
  }
}
});

      if (error) throw error;
      sellerSignupMode = false;
      if (result.user && result.session) {
        currentUser = result.user;

        await loadOrCreateProfile(currentUser);

        showMessage(
          "Your account has been created.",
          "success"
        );

        await loadDashboard();

      } else {
        showMessage(
          "Registration received. Please check your email to confirm your account.",
          "success"
        );

        authScreen();
      }

    } catch (error) {
      console.error(
        "GLOBAL MARKET registration error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );

      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // SEND PASSWORD RESET
  // -----------------------------------------------------

  async function sendPasswordReset(form) {
    const data = new FormData(form);

    const email = String(
      data.get("email") || ""
    ).trim();

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Sending...");

    try {
      const redirectTo =
  window.location.origin +
  window.location.pathname +
  "?gm_recovery=1";

      const { error } = await supabase.auth.resetPasswordForEmail(
        email,
        {
          redirectTo
        }
      );

      if (error) throw error;

      showMessage(
        "If the email is registered, a password reset link will be sent.",
        "success"
      );

      form.reset();

    } catch (error) {
      console.error(
        "GLOBAL MARKET password reset error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );

    } finally {
      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // UPDATE RECOVERED PASSWORD
  // -----------------------------------------------------

  async function updateRecoveredPassword(form) {
    const data = new FormData(form);

    const password = String(
      data.get("password") || ""
    );

    const confirmPassword = String(
      data.get("confirm_password") || ""
    );

    if (password.length < 8) {
      showMessage(
        "Password must contain at least 8 characters.",
        "error"
      );
      return;
    }

    if (password !== confirmPassword) {
      showMessage(
        "Passwords do not match.",
        "error"
      );
      return;
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Updating password...");

    try {
      const { error } = await supabase.auth.updateUser({
        password
      });

      if (error) throw error;

      recoveryMode = false;

      showMessage(
        "Your password has been updated. Please sign in.",
        "success"
      );

      await supabase.auth.signOut();

      currentUser = null;
      currentProfile = null;
      currentSeller = null;

      authScreen();

    } catch (error) {
      console.error(
        "GLOBAL MARKET password update error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );

      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // SIGN OUT
  // -----------------------------------------------------

  async function signOut() {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      currentUser = null;
      currentProfile = null;
      currentSeller = null;
updateHeaderAuthButton();
      gmActiveFloatingPanel = null;

    
      authScreen();

      showMessage(
        "You have signed out.",
        "success"
      );

    } catch (error) {
      console.error("GLOBAL MARKET sign-out error:", error);

      showMessage(
        getErrorMessage(error),
        "error"
      );
    }
  }

  // -----------------------------------------------------
  // LOAD OR CREATE PROFILE
  // -----------------------------------------------------

  async function loadOrCreateProfile(user) {
    if (!user) {
      currentProfile = null;
      return null;
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    if (profile) {
      currentProfile = profile;
      return profile;
    }

    const fullName =
      user.user_metadata?.full_name ||
      user.email?.split("@")[0] ||
      "Customer";

    const { data: newProfile, error: insertError } =
      await supabase
        .from("profiles")
        .insert({
          id: user.id,
          full_name: fullName
        })
        .select("*")
        .single();

    if (insertError) throw insertError;

    currentProfile = newProfile;

    return newProfile;
  }

  // -----------------------------------------------------
  // UPDATE HEADER AUTH BUTTON
  // -----------------------------------------------------

  function updateHeaderAuthButton() {
    const button = document.getElementById("gm-open-login");

    if (!button) return;

    if (currentUser) {
      button.innerHTML = 'Sign Out <span>→</span>';
      button.setAttribute("aria-label", "Sign Out");
    } else {
      button.innerHTML = 'Sign In <span>→</span>';
      button.setAttribute("aria-label", "Sign In");
    }
  }

  // Show sellers the public marketplace first, with a direct Dashboard link.
  function setPublicSellerNavigation(isSeller) {
    const sellerLink = document.querySelector(
      '.topbar nav [data-action="become-seller"], .topbar nav [data-action="open-seller-dashboard"]'
    );

    if (!sellerLink) return;

    if (isSeller) {
      sellerLink.textContent = "Dashboard";
      sellerLink.setAttribute("data-action", "open-seller-dashboard");
      sellerLink.setAttribute("href", "#sell");
    } else {
      sellerLink.textContent = "Become a Seller";
      sellerLink.setAttribute("data-action", "become-seller");
      sellerLink.setAttribute("href", "#sell");
    }
  }

  // -----------------------------------------------------
  // LOAD ACCOUNT DASHBOARD
  // -----------------------------------------------------
async function loadDashboard() {
    updateHeaderAuthButton();

    if (!currentUser) {
  
      app.innerHTML = "";
      currentProfile = null;
      currentSeller = null;

      document.body.classList.remove(
        "gm-account-active"
      );
      setPublicSellerNavigation(false);

      return;
    }

    document.body.classList.add(
      "gm-account-active"
    );

    try {
      await loadOrCreateProfile(currentUser);

      if (currentProfile?.role === "admin") {
        await adminScreen();
        await loadAdminOrders();
        return;
      }

      const { data: seller, error } = await supabase
        .from("sellers")
        .select("*")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;
if (seller) {
  currentSeller = seller;

  // Keep the public storefront visible after seller sign-in.
  setAccountPageVisibility(false);
  app.innerHTML = "";
  setPublicSellerNavigation(true);
  renderFloatingCartButton();
  return;
}

currentSeller = null;
setPublicSellerNavigation(false);

// Continue seller registration after email confirmation.
if (
  currentUser.user_metadata?.registration_type === "seller"
) {
  sellerRegistrationScreen();
  return;
}

await buyerScreen();
      
    } catch (error) {
      console.error(
        "GLOBAL MARKET dashboard error:",
        error
      );

      showMessage(
        "Unable to load your dashboard: " +
        getErrorMessage(error),
        "error"
      );
    }
  }

  // -----------------------------------------------------
  // BUYER DASHBOARD
  // -----------------------------------------------------

  async function buyerScreen() {
    setAccountPageVisibility(true);
    app.innerHTML = `
      ${header("Buyer Dashboard")}

      <section class="gm-panel">

        <div class="gm-row">
          <div>
            <h2>
              Welcome,
              ${escapeHTML(
                currentProfile?.full_name ||
                currentUser?.email ||
                "Customer"
              )}
            </h2>

            <p>Explore products and manage your orders.</p>
          </div>

          <button
            type="button"
            data-action="logout"
            class="gm-button secondary">
            Sign Out
          </button>
        </div>

        <div class="gm-floating-window"
          data-floating-panel="buyer-products">

          <div class="gm-floating-window-header">
            <h3>Marketplace</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">
              ×
            </button>
          </div>

          <div class="gm-product-filters">
            <input
              id="gm-search"
              type="search"
              placeholder="Search products...">

            <div class="gm-category-buttons" id="gm-category-buttons">

  <button type="button"
    class="gm-category-button active"
    data-category="all">
    <span class="gm-category-icon">🌍</span>
    <span>All Categories</span>
  </button>

  <button type="button"
    class="gm-category-button"
    data-category="Electronics">
    <span class="gm-category-icon">📱</span>
    <span>Electronics</span>
  </button>

  <button type="button"
    class="gm-category-button"
    data-category="Fashion">
    <span class="gm-category-icon">👕</span>
    <span>Fashion</span>
  </button>

  <button type="button"
    class="gm-category-button"
    data-category="Home & living">
    <span class="gm-category-icon">🏠</span>
    <span>Home & Living</span>
  </button>

  <button type="button"
    class="gm-category-button"
    data-category="Sports">
    <span class="gm-category-icon">⚽</span>
    <span>Sports</span>
  </button>

</div>
          </div>

          <div id="gm-public-products"
            class="gm-product-grid">
            <p>Loading products...</p>
          </div>
        </div>

        <div class="gm-floating-window"
          data-floating-panel="buyer-orders">

          <div class="gm-floating-window-header">
            <h3>My Orders</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">
              ×
            </button>
          </div>

          <div id="gm-my-orders">
            <p>Loading your orders...</p>
          </div>
        </div>

        <div class="gm-floating-window"
          data-floating-panel="buyer-account">

          <div class="gm-floating-window-header">
            <h3>My Account</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">
              ×
            </button>
          </div>

          <p>
            Name:
            ${escapeHTML(currentProfile?.full_name || "")}
          </p>

          <p>
            Email:
            ${escapeHTML(currentUser?.email || "")}
          </p>

          <button
            type="button"
            data-action="logout">
            Sign Out
          </button>
        </div>

      </section>
    `;

    renderBuyerTopMenu();

    renderFloatingCartButton();

    // Load orders and products independently.
    const ordersTask = loadMyOrders().catch(error => {
      console.error("GLOBAL MARKET orders error:", error);
      showMessage("Could not load your orders.", "error");
    });

    const productsTask = loadPublicProducts().catch(error => {
      console.error("GLOBAL MARKET products error:", error);
      showMessage("Could not load marketplace products.", "error");
    });

    await Promise.allSettled([
      ordersTask,
      productsTask
    ]);
  }

  // -----------------------------------------------------
  // SUBMIT PRODUCT REVIEW
  // -----------------------------------------------------

  async function submitProductReview(form) {
    if (!currentUser) {
      showMessage(
        "Please sign in to submit a review.",
        "error"
      );
      return;
    }

    const orderId = form.dataset.orderId;
    const productId = form.dataset.productId;

    const data = new FormData(form);

    const rating = safeNumber(data.get("rating"), 0);

    const comment = String(
      data.get("comment") || ""
    ).trim();

    if (!orderId || !productId) {
      showMessage(
        "Order or product information is missing.",
        "error"
      );
      return;
    }

    if (rating < 1 || rating > 5) {
      showMessage(
        "Please select a rating from 1 to 5.",
        "error"
      );
      return;
    }

    if (!comment || comment.length > 2000) {
      showMessage(
        "Please write a review between 1 and 2000 characters.",
        "error"
      );
      return;
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Submitting...");

    try {
      const { error } = await supabase.rpc(
        "gm_create_product_review",
        {
          p_order_id: orderId,
          p_product_id: productId,
          p_rating: rating,
          p_comment: comment
        }
      );

      if (error) throw error;

      showMessage(
        "Your review has been submitted for moderation.",
        "success"
      );

      await loadMyOrders();
      await loadPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET review submission error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );

      setButtonLoading(button, false);
    }
  }

  // =====================================================
  // END OF PART 3
  // PART 4 CONTINUES WITH SELLER DASHBOARD,
  // SELLER PRODUCTS, SHIPPING AND SUBSCRIPTIONS
  // =====================================================

  // =====================================================
  // GLOBAL MARKET — PART 4/5
  // SELLER DASHBOARD, PRODUCTS, SHIPPING AND SUBSCRIPTION
  // =====================================================

  // -----------------------------------------------------
  // SELLER REGISTRATION SCREEN
  // -----------------------------------------------------

  function sellerRegistrationScreen() {
    setAccountPageVisibility(true);

    app.innerHTML = `
      ${header("Become a Seller")}

      <section class="gm-panel gm-seller-registration-panel">
        <h2>Open Your Store</h2>

        <p>
          Apply to become a GLOBAL MARKET seller.
          Your store must be approved before selling.
        </p>

        <form id="gm-seller-registration-form"
          class="gm-seller-registration-form">

          <label>Store Name *</label>
          <input
            name="store_name"
            required
            maxlength="120">

          <label>Country *</label>
          <input
            name="country"
            required
            value="Hungary">

          <label>Store Description</label>
          <textarea
            name="description"
            maxlength="2000"></textarea>

          <button type="submit" class="gm-button">
            Submit Seller Application
          </button>
        </form>
      </section>
    `;

    // RESTORE SELLER REGISTRATION DRAFT
    const form = document.getElementById(
      "gm-seller-registration-form"
    );

    const draftKey =
      "global_market_seller_registration_draft";

    try {
      const savedDraft = JSON.parse(
        localStorage.getItem(draftKey) || "{}"
      );

      form.elements.namedItem("store_name").value =
        savedDraft.store_name || "";

      form.elements.namedItem("country").value =
        savedDraft.country || "Hungary";

      form.elements.namedItem("description").value =
        savedDraft.description || "";

    } catch (error) {
      console.error("Seller draft restore error:", error);
    }

    // AUTO SAVE FORM WHILE TYPING
    form.addEventListener("input", () => {
      try {
        const draft = {
          store_name:
            form.elements.namedItem("store_name").value,

          country:
            form.elements.namedItem("country").value,

          description:
            form.elements.namedItem("description").value
        };

        localStorage.setItem(
          draftKey,
          JSON.stringify(draft)
        );

      } catch (error) {
        console.error("Seller draft save error:", error);
      }
    });
  }


  // -----------------------------------------------------
  // SUBMIT SELLER REGISTRATION
  // -----------------------------------------------------

  async function submitSellerRegistration(form) {
    if (!currentUser) {
      showMessage("Please sign in first.", "error");
      return;
    }

    const data = new FormData(form);

    const storeName = String(
      data.get("store_name") || ""
    ).trim();

    const country = String(
      data.get("country") || ""
    ).trim();

    const description = String(
      data.get("description") || ""
    ).trim();

    if (!storeName || !country) {
      showMessage(
        "Store name and country are required.",
        "error"
      );
      return;
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Submitting...");

    try {
      const { data: existing, error: checkError } =
        await supabase
          .from("sellers")
          .select("id")
          .eq("user_id", currentUser.id)
          .maybeSingle();

      if (checkError) throw checkError;

      if (existing) {
        localStorage.removeItem(
          "global_market_seller_registration_draft"
        );

        showMessage(
          "You already have a seller application.",
          "info"
        );

        await loadSellerDashboard();
        return;
      }

      const { error } = await supabase
        .from("sellers")
        .insert({
          user_id: currentUser.id,
          store_name: storeName,
          country,
          description,
          commission_rate: 3,
          subscription_price_eur: 10,
          subscription_status: "pending",
          is_approved: false
        });

      if (error) throw error;

      // CLEAR DRAFT ONLY AFTER SUCCESSFUL INSERT
      localStorage.removeItem(
        "global_market_seller_registration_draft"
      );

      showMessage(
        "Your seller application has been submitted.",
        "success"
      );

      await loadSellerDashboard();

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller registration error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );

      setButtonLoading(button, false);
    }
  }


  // -----------------------------------------------------
  // LOAD SELLER DASHBOARD
  // -----------------------------------------------------

  async function loadSellerDashboard() {
    if (!currentUser) return;

    const { data: seller, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!seller) {
      currentSeller = null;
      sellerRegistrationScreen();
      return;
    }

    currentSeller = seller;

    await sellerScreen();
  }


function sellerSubscriptionIsActive() {
  if (!currentSeller) return false;

  if (
    !currentSeller.is_approved ||
    currentSeller.account_status !== "active" ||
    currentSeller.subscription_status !== "active"
  ) {
    return false;
  }

  // Free sellers have no expiration date.
  if (currentSeller.subscription_type === "free") {
    return !currentSeller.subscription_expires_at;
  }

  // Paid sellers must have a valid expiration date.
  if (currentSeller.subscription_type === "paid") {
    const expiresAt =
      currentSeller.subscription_expires_at ||
      currentSeller.expires_at;

    if (!expiresAt) return false;

    return new Date(expiresAt).getTime() > Date.now();
  }

  return false;
}


  // -----------------------------------------------------
  // START SELLER SUBSCRIPTION CHECKOUT
  // -----------------------------------------------------

  async function startSellerSubscriptionCheckout() {
    if (!currentUser || !currentSeller) {
      showMessage(
        "Seller account not found.",
        "error"
      );
      return;
    }

    if (!currentSeller.is_approved) {
      showMessage(
        "Your seller application must be approved first.",
        "error"
      );
      return;
    }

    if (sellerSubscriptionIsActive()) {
      showMessage(
        "Your seller subscription is already active.",
        "info"
      );
      return;
    }

    try {
      const { data, error } =
        await supabase.functions.invoke(
          "stripe-create-seller-subscription",
          {
            body: {
              seller_id: currentSeller.id
            }
          }
        );

      if (error) throw error;

      const url = data?.url || data?.checkout_url;

      if (!url || !/^https:\/\//i.test(url)) {
        throw new Error(
          "Subscription payment URL was not returned."
        );
      }

      window.location.assign(url);

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller subscription error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    }
  }


  // -----------------------------------------------------
  // BUYER TOP MENU
  // -----------------------------------------------------

  function renderBuyerTopMenu() {
    const topbarNav = document.querySelector(".topbar nav");

    if (!topbarNav) {
      console.error("GLOBAL MARKET: Top navigation not found.");
      return;
    }

    document.getElementById("gm-seller-top-menu")?.remove();
    document.getElementById("gm-buyer-top-menu")?.remove();

    topbarNav.insertAdjacentHTML("afterend", `
      <nav id="gm-buyer-top-menu"
        aria-label="Buyer dashboard menu">

        <button type="button"
          data-action="toggle-panel"
          data-panel="buyer-products">
          Marketplace
        </button>

        <button type="button"
          data-action="toggle-panel"
          data-panel="buyer-orders">
          My Orders
        </button>

        <button type="button"
          data-action="toggle-panel"
          data-panel="buyer-account">
          My Account
        </button>

        <button type="button"
          data-action="go-home">
          Home
        </button>

      </nav>
    `);
  }

 
  // -----------------------------------------------------
  // SELLER TOP MENU
  // -----------------------------------------------------

  function renderSellerTopMenu() {
    const topbarNav = document.querySelector(".topbar nav");

    if (!topbarNav) {
      console.error(
        "GLOBAL MARKET: Top navigation not found."
      );
      return;
    }

    // Remove existing dashboard menus
    document.getElementById("gm-seller-top-menu")?.remove();
    document.getElementById("gm-buyer-top-menu")?.remove();

    // Create seller dashboard menu
    topbarNav.insertAdjacentHTML("afterend", `
      <nav
        id="gm-seller-top-menu"
        aria-label="Seller dashboard menu"
      >

        <button
          type="button"
          data-action="toggle-panel"
          data-panel="seller-summary"
        >
          Dashboard
        </button>

        <button
          type="button"
          data-action="toggle-panel"
          data-panel="seller-orders"
        >
          My Orders
        </button>

        <button
          type="button"
          data-action="toggle-panel"
          data-panel="seller-add-product"
        >
          Add Product
        </button>

        <button
          type="button"
          data-action="toggle-panel"
          data-panel="seller-products"
        >
          Products
        </button>

        <button
          type="button"
          data-action="toggle-panel"
          data-panel="seller-shipping"
        >
          Shipping
        </button>

        <button
          type="button"
          data-action="toggle-panel"
          data-panel="seller-reviews"
        >
          Reviews
        </button>

      </nav>
    `);

    console.log(
      "GLOBAL MARKET: Seller dashboard menu rendered."
    );
  }

  // -----------------------------------------------------
  // SELLER PRODUCT AUTO-SAVE DRAFT
  // -----------------------------------------------------

  let sellerProductDraft = {
    name: "",
    description: "",
    price_eur: "",
    stock: "",
    category: "",
    colors: [],
    images: [],
    video: null
  };

  function saveSellerProductDraft() {
    const form = document.getElementById("gm-add-product-form");
    if (!form) return;

    sellerProductDraft.name = form.elements.name.value;
    sellerProductDraft.description = form.elements.description.value;
    sellerProductDraft.price_eur = form.elements.price_eur.value;
    sellerProductDraft.stock = form.elements.stock.value;
    sellerProductDraft.category = form.elements.category.value;

    sellerProductDraft.colors = Array.from(
      form.querySelectorAll('[name="colors"]:checked')
    ).map(input => input.value);

    sellerProductDraft.images = Array.from(
      form.querySelector('[name="images"]')?.files || []
    );

    sellerProductDraft.video =
      form.querySelector('[name="video"]')?.files?.[0] || null;
  }

  function restoreSellerProductDraft() {
    const form = document.getElementById("gm-add-product-form");
    if (!form) return;

    const draft = sellerProductDraft;

    form.elements.name.value = draft.name;
    form.elements.description.value = draft.description;
    form.elements.price_eur.value = draft.price_eur;
    form.elements.stock.value = draft.stock;
    form.elements.category.value = draft.category;

    form.querySelectorAll('[name="colors"]').forEach(input => {
      input.checked = draft.colors.includes(input.value);
    });

    try {
      if (typeof DataTransfer !== "undefined") {
        const imageTransfer = new DataTransfer();

        draft.images.forEach(file => imageTransfer.items.add(file));

        const imageInput = form.querySelector('[name="images"]');

        if (imageInput) imageInput.files = imageTransfer.files;

        const videoTransfer = new DataTransfer();

        if (draft.video) {
          videoTransfer.items.add(draft.video);
        }

        const videoInput = form.querySelector('[name="video"]');

        if (videoInput) videoInput.files = videoTransfer.files;
      }
    } catch (error) {
      console.warn("Could not restore selected files:", error);
    }

    const preview = document.getElementById(
      "gm-product-image-preview"
    );

    if (preview) {
      preview.innerHTML = draft.images.map(file => {
        const url = URL.createObjectURL(file);

        return `
          <img
            src="${url}"
            alt="Image preview"
            style="width:75px;height:75px;object-fit:cover;border-radius:8px;margin:4px;">
        `;
      }).join("");
    }
  }

function getSellerBannerPath(publicUrl) {
  if (!publicUrl) return null;

  try {
    const url = new URL(publicUrl);
    const marker = "/storage/v1/object/public/seller-banners/";

    const index = url.pathname.indexOf(marker);
    if (index === -1) return null;

    return decodeURIComponent(
      url.pathname.slice(index + marker.length)
    );
  } catch {
    return null;
  }
}


async function uploadSellerBanner(file) {
  if (!currentUser || !currentSeller) {
    showMessage("Please sign in to manage your store banner.", "error");
    return;
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    showMessage("Please select a JPG, PNG, or WEBP image.", "error");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showMessage("The banner image must be smaller than 5 MB.", "error");
    return;
  }

  const extension = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  }[file.type];

  const path =
    `${currentUser.id}/${Date.now()}-store-banner.${extension}`;

  const oldBannerUrl = currentSeller.store_banner_url;
  const oldBannerPath = getSellerBannerPath(oldBannerUrl);

  const input = document.getElementById("gm-store-banner-file");

  if (input) input.disabled = true;

  try {
    const { error: uploadError } = await supabase.storage
      .from("seller-banners")
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from("seller-banners")
      .getPublicUrl(path);

    const publicUrl = publicUrlData?.publicUrl;

    if (!publicUrl) {
      throw new Error("Could not create the banner image URL.");
    }

    const { data, error } = await supabase
      .from("sellers")
      .update({
        store_banner_url: publicUrl
      })
      .eq("id", currentSeller.id)
      .eq("user_id", currentUser.id)
      .select("id, store_banner_url")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error("The store banner could not be saved.");
    }

    currentSeller.store_banner_url = publicUrl;

    const removeButton = document.getElementById("gm-remove-store-banner");
    if (removeButton) removeButton.style.display = "inline-flex";

    const uploadLabel = document.querySelector(
      'label[for="gm-store-banner-file"]'
    );
    if (uploadLabel) uploadLabel.textContent = "Change Photo";

    const preview = document.getElementById("gm-store-banner-preview");

    if (preview) {
      preview.src = publicUrl;
      preview.style.display = "block";
    }

    if (oldBannerPath && oldBannerPath !== path) {
      const { error: removeError } = await supabase.storage
        .from("seller-banners")
        .remove([oldBannerPath]);

      if (removeError) {
        console.warn("Old banner cleanup failed:", removeError);
      }
    }

    showMessage("Store banner updated successfully.", "success");

  } catch (error) {
    console.error("Store banner upload error:", error);

    await supabase.storage
      .from("seller-banners")
      .remove([path]);

    showMessage(getErrorMessage(error), "error");

  } finally {
    if (input) {
      input.disabled = false;
      input.value = "";
    }
  }
}


async function removeSellerBanner() {
  if (!currentUser || !currentSeller) return;

  const oldBannerUrl = currentSeller.store_banner_url;

  if (!oldBannerUrl) {
    showMessage("There is no store banner to remove.", "error");
    return;
  }

  const oldBannerPath = getSellerBannerPath(oldBannerUrl);

  try {
    const { data, error } = await supabase
      .from("sellers")
      .update({
        store_banner_url: null
      })
      .eq("id", currentSeller.id)
      .eq("user_id", currentUser.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error("The store banner could not be removed.");
    }

    currentSeller.store_banner_url = null;

    const removeButton = document.getElementById("gm-remove-store-banner");
    if (removeButton) removeButton.style.display = "none";

    const uploadLabel = document.querySelector(
      'label[for="gm-store-banner-file"]'
    );
    if (uploadLabel) uploadLabel.textContent = "Upload Photo";

    if (oldBannerPath) {
      const { error: removeError } = await supabase.storage
        .from("seller-banners")
        .remove([oldBannerPath]);

      if (removeError) {
        console.warn("Banner storage cleanup failed:", removeError);
      }
    }

    const preview = document.getElementById("gm-store-banner-preview");

    if (preview) {
      preview.removeAttribute("src");
      preview.style.display = "none";
    }

    showMessage("Store banner removed successfully.", "success");

  } catch (error) {
    console.error("Store banner removal error:", error);
    showMessage(getErrorMessage(error), "error");
  }
}

// -----------------------------------------------------
// SELLER DASHBOARD SCREEN
// -----------------------------------------------------

async function sellerScreen() {
  setAccountPageVisibility(true);

  const active = sellerSubscriptionIsActive();

  const approved = Boolean(
    currentSeller?.is_approved
  );

  const expiresAt =
    currentSeller?.subscription_expires_at ||
    currentSeller?.expires_at;

  app.innerHTML = `
    ${header("Seller Dashboard")}

    <section class="gm-panel gm-seller-dashboard">

      <!-- COMPACT STORE BANNER UPLOAD -->
      <div class="gm-store-banner-section" style="
        display:flex;
        justify-content:flex-end;
        margin:0 0 10px;
      ">
        <label
          for="gm-store-banner-file"
          class="gm-button"
          style="
            display:inline-flex;
            align-items:center;
            gap:5px;
            padding:5px 9px;
            font-size:11px;
            line-height:1.2;
            margin:0;
            border-radius:8px;
          "
        >
          ${currentSeller?.store_banner_url ? 'Change Photo' : 'Upload Photo'}
        </label>

        <input
          type="file"
          id="gm-store-banner-file"
          accept="image/jpeg,image/png,image/webp"
          style="display:none;"
        >
      </div>

      <!-- SELLER ACCOUNT -->
      <div
        class="gm-floating-window"
        data-floating-panel="seller-summary"
      >

        <div class="gm-floating-window-header">
          <h3>Seller Account</h3>

          <button
            type="button"
            class="gm-floating-close"
            data-action="close-floating-panel"
          >×</button>
        </div>

        <p>
          Approval:
          <strong>
            ${approved ? "Approved" : "Pending approval"}
          </strong>
        </p>

        <p>
          Account status:
          <strong>
            ${escapeHTML(
              currentSeller?.account_status || "active"
            )}
          </strong>
        </p>

        <p>
          Subscription:
          <strong>
            ${
              currentSeller?.subscription_type === "free"
                ? "Free — Active"
                : escapeHTML(
                    currentSeller?.subscription_status || "pending"
                  )
            }
          </strong>
        </p>

        ${
          currentSeller?.account_status === "suspended"
            ? `
              <p style="color:#c0392b;font-weight:600;">
                Your seller account has been suspended by the administrator.
              </p>
            `
            : ""
        }

        <p>
          Monthly subscription:
          <strong>
            ${
              currentSeller?.subscription_type === "free"
                ? "Free — €0"
                : "€10"
            }
          </strong>
        </p>

        <p>Marketplace commission: 3%</p>

        ${
          expiresAt
            ? `
              <p>
                Subscription expires:
                ${escapeHTML(
                  new Date(expiresAt).toLocaleDateString()
                )}
              </p>
            `
            : ""
        }

        ${
          approved &&
          !active &&
          currentSeller?.subscription_type !== "free" &&
          currentSeller?.account_status !== "suspended"
            ? `
              <button
                type="button"
                class="gm-button"
                data-action="seller-subscription"
              >
                Pay €10 Monthly Subscription
              </button>
            `
            : ""
        }

        ${
          !approved
            ? `<p>Your store is waiting for admin approval.</p>`
            : ""
        }

      </div>

      <!-- SELLER ORDERS -->
      <div
        class="gm-floating-window"
        data-floating-panel="seller-orders"
      >

        <div class="gm-floating-window-header">
          <h3>My Orders</h3>

          <button
            type="button"
            class="gm-floating-close"
            data-action="close-floating-panel"
          >×</button>
        </div>

        <div id="gm-seller-orders">
          <p>Loading seller orders...</p>
        </div>

      </div>

      <!-- ADD PRODUCT -->
      <div
        class="gm-floating-window"
        data-floating-panel="seller-add-product"
      >

        <div class="gm-floating-window-header">
          <h3>Add Product</h3>

          <button
            type="button"
            class="gm-floating-close"
            data-action="close-floating-panel"
          >×</button>
        </div>

        ${
          active
            ? `
              <form id="gm-add-product-form">

                <label>Product Name *</label>
                <input
                  name="name"
                  required
                  maxlength="180"
                >

                <label>Description</label>
                <textarea
                  name="description"
                  maxlength="5000"
                ></textarea>

                <label>Price (EUR) *</label>
                <input
                  type="number"
                  name="price_eur"
                  min="0.01"
                  step="0.01"
                  required
                >

                <label>Stock *</label>
                <input
                  type="number"
                  name="stock"
                  min="0"
                  step="1"
                  required
                >

                <label>Category *</label>
                <select name="category" required>
                  <option value="">Select category</option>
                  <option value="Electronics">Electronics</option>
                  <option value="Fashion">Fashion</option>
                  <option value="Home & living">Home & living</option>
                  <option value="Sports">Sports</option>
                  <option value="Other">Other</option>
                </select>

                <section class="gm-product-size-builder">
                  <div class="gm-product-size-heading">
                    <div>
                      <strong>Size & Variants</strong>
                      <small>Choose the size system and mark only sizes you actually have in stock.</small>
                    </div>
                    <span class="gm-size-required-tag">Optional</span>
                  </div>
                  <label for="gm-product-size-type">Product size type</label>
                  <select name="size_type" id="gm-product-size-type">
                    <option value="none">No size selection</option>
                    <option value="clothing">Clothing sizes</option>
                    <option value="shoes">Shoe sizes (EU)</option>
                  </select>
                  <div id="gm-clothing-size-options" class="gm-size-check-grid" hidden>
                    <p>Available clothing sizes</p>
                    ${FASHION_SIZES.map(size => `
                      <label class="gm-size-check">
                        <input type="checkbox" name="sizes" value="${size}" form="gm-add-product-form">
                        <span>${size}</span>
                      </label>
                    `).join("")}
                  </div>
                  <div id="gm-shoe-size-options" class="gm-size-check-grid" hidden>
                    <p>Available shoe sizes (EU)</p>
                    ${SHOE_SIZES.map(size => `
                      <label class="gm-size-check">
                        <input type="checkbox" name="sizes" value="${size}" form="gm-add-product-form">
                        <span>${size.replace("EU ", "")}</span>
                      </label>
                    `).join("")}
                  </div>
                  <small class="gm-size-helper">Customers will only see the sizes selected here.</small>
                </section>

                <details class="gm-color-builder" style="margin:12px 0;border:1px solid #dce7e1;border-radius:12px;background:#fff;padding:10px;">
                  <summary style="display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;font-weight:700;list-style:none;">
                    <span>Available Colors</span>
                    <small style="font-weight:500;color:#66756e;">Tap to choose colors ▾</small>
                  </summary>

                  <p style="font-size:12px;color:#66756e;margin:8px 0;">
                    Select product images first, then use AI to detect colors. Confirm only colors available in stock.
                  </p>

                  <button
                    type="button"
                    class="gm-button"
                    data-action="detect-product-colors"
                    style="margin:6px 0 8px;background:#245caa;padding:8px 12px;font-size:13px;"
                  >
                    AI Detect Colors
                  </button>

                  <div
                    id="gm-ai-color-status"
                    style="margin:6px 0;font-size:12px;"
                  ></div>

                  <div
                    id="gm-product-color-checkboxes"
                    class="gm-product-color-checkboxes"
                  ></div>

                  <div
                    id="gm-manual-product-colors"
                    style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0;"
                  >
                    ${["Black","White","Brown","Pink","Gray","Blue","Red","Green","Beige","Yellow","Orange","Purple","Navy","Cream"].map(color => `
                      <label style="display:flex;align-items:center;justify-content:flex-start;gap:5px;padding:6px 5px;border:1px solid #dce7e1;border-radius:8px;background:#fff;font-size:11px;min-width:0;">
                        <input
                          type="checkbox"
                          name="colors"
                          form="gm-add-product-form"
                          value="${color}"
                          style="width:14px;height:14px;min-width:14px;margin:0;"
                        >
                        <span>${color}</span>
                      </label>
                    `).join("")}
                  </div>
                </details>

                

                <label>Product Images (up to 20)</label>

                <input
                  type="file"
                  name="images"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                >

                <div id="gm-product-image-preview"></div>

                <label>Product Video (Optional)</label>

                <input
                  type="file"
                  name="video"
                  accept="video/mp4,video/quicktime"
                >

                <small>MP4 or MOV — Maximum 30 MB</small>

                <button type="submit" class="gm-button">
                  Add Product
                </button>

              </form>
            `
            : `
              <p>
                ${
                  currentSeller?.account_status === "suspended"
                    ? "Your seller account is suspended. Please contact the administrator."
                    : "Product listing is disabled until your seller account is approved and your subscription is active."
                }
              </p>
            `
        }

      <div class="gm-bulk-import-section" style="margin-top:18px;padding-top:16px;border-top:1px solid #dce7e1;">
        <h3>Import Multiple Products</h3>
        <p style="font-size:13px;color:#66756e;">Paste one JSON list containing up to 50 products. Each product will be submitted for admin approval. Use only product images you are authorized to publish.</p>
        <form id="gm-bulk-product-form">
          <label for="gm-bulk-products-json">Products JSON</label>
          <textarea id="gm-bulk-products-json" name="products_json" rows="10" required spellcheck="false" placeholder='[{"name":"Product name","description":"Description","price_eur":12.99,"stock":10,"category":"Fashion","colors":["Black"],"image_urls":["https://example.com/image.jpg"],"weight_kg":0.5}]' style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #d5e2db;border-radius:10px;font:12px/1.5 monospace;"></textarea>
          <button type="submit" class="gm-button" style="width:100%;margin-top:12px;">Import Products</button>
        </form>
      </div>

      </div>

      <!-- MY PRODUCTS -->
      <div
        class="gm-floating-window"
        data-floating-panel="seller-products"
      >

        <div class="gm-floating-window-header">
          <h3>My Products</h3>

          <button
            type="button"
            class="gm-floating-close"
            data-action="close-floating-panel"
          >×</button>
        </div>

        <div id="gm-seller-products">
          <p>Loading products...</p>
        </div>

      </div>

      <!-- SHIPPING -->
      <div
        class="gm-floating-window"
        data-floating-panel="seller-shipping"
      >

        <div class="gm-floating-window-header">
          <h3>Shipping Rates</h3>

          <button
            type="button"
            class="gm-floating-close"
            data-action="close-floating-panel"
          >×</button>
        </div>

        ${
          active
            ? `
              <form id="gm-shipping-rate-form">

                <label>Country Code (ISO 2 letters)</label>
                <input
                  name="country_code"
                  required
                  maxlength="2"
                  placeholder="HU"
                >

                <label>Minimum Weight (kg)</label>
                <input
                  type="number"
                  name="min_weight_kg"
                  min="0"
                  step="0.01"
                  value="0"
                  required
                >

                <label>Maximum Weight (kg)</label>
                <input
                  type="number"
                  name="max_weight_kg"
                  min="0.01"
                  step="0.01"
                  required
                >

                <label>Shipping Fee (EUR)</label>
                <input
                  type="number"
                  name="shipping_fee_eur"
                  min="0"
                  step="0.01"
                  required
                >

                <label>Delivery Days</label>
                <input
                  type="number"
                  name="delivery_days"
                  min="1"
                  step="1"
                  required
                >

                <button type="submit">
                  Save Shipping Rate
                </button>

              </form>
            `
            : `
              <p>
                Activate your subscription to manage shipping rates.
              </p>
            `
        }

        <div id="gm-seller-shipping-rates"></div>

      </div>

      <!-- CUSTOMER REVIEWS -->
      <div
        class="gm-floating-window"
        data-floating-panel="seller-reviews"
      >

        <div class="gm-floating-window-header">
          <h3>Customer Reviews</h3>

          <button
            type="button"
            class="gm-floating-close"
            data-action="close-floating-panel"
          >×</button>
        </div>

        <div id="gm-seller-reviews">
          <p>Loading reviews...</p>
        </div>

      </div>

    </section>
  `;

  // STORE BANNER UPLOAD
  const bannerInput = document.getElementById(
    "gm-store-banner-file"
  );

  bannerInput?.addEventListener("change", async event => {
    const file = event.target.files?.[0];

    if (!file) return;

    await uploadSellerBanner(file);
  });

  // STORE BANNER REMOVE
  document
    .getElementById("gm-remove-store-banner")
    ?.addEventListener("click", async () => {
      await removeSellerBanner();
    });

  renderSellerTopMenu();

  restoreSellerProductDraft();

  renderFloatingCartButton();

  await Promise.allSettled([
    loadSellerProducts(),
    loadSellerReviews(),
    loadSellerShippingRates(),
    loadSellerOrders()
  ]);
}

  // -----------------------------------------------------
  // LOAD SELLER PRODUCTS
  // -----------------------------------------------------

  async function loadSellerProducts() {
    const container = document.getElementById(
      "gm-seller-products"
    );

    if (!container || !currentSeller) return;

    try {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("seller_id", currentSeller.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!data?.length) {
        container.innerHTML = "<p>You have no products yet.</p>";
        return;
      }

      container.innerHTML = data.map(product => `
        <article class="gm-card">

          <h4>${escapeHTML(product.name || "Product")}</h4>

          <p>Price: ${money(product.price_eur ?? product.price)}</p>
          <p>Stock: ${safeNumber(product.stock)}</p>

          <p>
            Status:
            ${escapeHTML(product.approval_status || "pending")}
          </p>

          <p>
            Visibility:
            ${product.is_active ? "Active" : "Inactive"}
          </p>

          <div class="gm-row">
            <button
              type="button"
              data-action="edit-seller-product"
              data-product-id="${escapeHTML(product.id)}">
              Edit
            </button>

            <button
              type="button"
              data-action="toggle-seller-product"
              data-product-id="${escapeHTML(product.id)}"
              data-active="${product.is_active ? "false" : "true"}">
              ${product.is_active ? "Deactivate" : "Activate"}
            </button>

            <button
              type="button"
              data-action="mark-sold-out"
              data-product-id="${escapeHTML(product.id)}">
              Mark Sold Out
            </button>

            <button
              type="button"
              data-action="delete-seller-product"
              data-product-id="${escapeHTML(product.id)}">
              Delete
            </button>
          </div>

        </article>
      `).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller products error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load your products.</p>";
    }
  }
// -----------------------------------------------------
// AI PRODUCT COLOR DETECTION
// -----------------------------------------------------

function productImageToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);

    reader.onerror = () => {
      reject(new Error("Could not read product image."));
    };

    reader.readAsDataURL(file);
  });
}

async function detectProductColors(button) {
  const form = button.closest("#gm-add-product-form");

  if (!form || !currentUser || !currentSeller) {
    showMessage("Please sign in as a seller first.", "error");
    return;
  }

  if (!sellerSubscriptionIsActive()) {
    showMessage(
      "An approved and active seller account is required.",
      "error"
    );
    return;
  }

  const input = form.querySelector('[name="images"]');
  const files = Array.from(input?.files || []);

  if (!files.length) {
    showMessage("Please select product images first.", "error");
    return;
  }

  if (files.length > 20) {
    showMessage("You can select a maximum of 20 images.", "error");
    return;
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  for (const file of files) {
    if (
      !allowedTypes.includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      showMessage(
        "Images must be JPG, PNG or WEBP and smaller than 5 MB.",
        "error"
      );
      return;
    }
  }

  const status = document.getElementById(
    "gm-ai-color-status"
  );

  const container = document.getElementById(
    "gm-product-color-checkboxes"
  );

  if (!status || !container) return;

  button.disabled = true;
  button.textContent = "Analyzing Images...";

  status.textContent =
    "AI is analyzing your product images. Please wait.";

  try {
    const detectedColors = new Map();

    // Analyze images in small batches to avoid oversized AI requests.
    for (let offset = 0; offset < files.length; offset += 5) {
      const batch = files.slice(offset, offset + 5);

      status.textContent =
        "AI is analyzing images " +
        (offset + 1) +
        "–" +
        Math.min(offset + batch.length, files.length) +
        " of " +
        files.length +
        ".";

      const images = await Promise.all(
        batch.map(productImageToDataURL)
      );

      const { data, error } = await supabase.functions.invoke(
        "detect-product-colors",
        {
          body: { images }
        }
      );

      if (error) throw error;

      if (!data?.success || !Array.isArray(data.colors)) {
        throw new Error(
          data?.error || "Color detection failed."
        );
      }

      for (const color of data.colors) {
        if (
          !color ||
          typeof color.name !== "string" ||
          !/^#[0-9a-f]{6}$/i.test(color.hex || "") ||
          !color.name.trim()
        ) continue;

        const key = color.name.trim().toLowerCase();
        const previous = detectedColors.get(key);

        if (
          !previous ||
          Number(color.confidence || 0) > Number(previous.confidence || 0)
        ) {
          detectedColors.set(key, color);
        }
      }
    }

    const validColors = Array.from(detectedColors.values());

    if (!validColors.length) {
      status.textContent = "No reliable colors were detected.";
      return;
    }

    container.innerHTML = validColors.map((color, index) => {
      const name = color.name.trim();
      const hex = color.hex.toUpperCase();
      const confidence = Number(color.confidence);

      return `
        <label style="
          display:flex;
          align-items:center;
          gap:9px;
          padding:9px;
          margin:5px 0;
          border:1px solid #dce7e1;
          border-radius:9px;
          background:#fff;
        ">
          <input
            type="checkbox"
            name="colors"
            form="gm-add-product-form"
            value="${escapeHTML(name)}"
            data-color-hex="${hex}"
            checked
            style="width:auto;"
          >

          <span style="
            width:25px;
            height:25px;
            flex-shrink:0;
            border-radius:50%;
            background:${hex};
            border:1px solid #ccc;
          "></span>

          <span>
            <strong>${escapeHTML(name)}</strong>
            <small style="display:block;color:#66756e;">
              ${hex}
              ${
                Number.isFinite(confidence)
                  ? " · " + Math.round(confidence * 100) + "% confidence"
                  : ""
              }
            </small>
          </span>
        </label>
        <div style="margin:0 0 12px 34px;padding:8px;border:1px dashed #dce7e1;border-radius:8px;">
          <small style="display:block;margin-bottom:5px;">Choose the uploaded photo for ${escapeHTML(name)} (optional)</small>
          <select data-color-image data-color-name="${escapeHTML(name)}" form="gm-add-product-form" style="width:100%;font-size:13px;padding:8px;">
            <option value="">Use the main product photo</option>
            ${files.map((file, imageIndex) => `<option value="${imageIndex}">Photo ${imageIndex + 1} — ${escapeHTML(file.name)}</option>`).join("")}
          </select>
        </div>
      `;
    }).join("");

    // Persist the detected selection immediately, independent of later DOM changes.
    sellerProductDraft.colors = validColors.map(color => color.name.trim());

    status.textContent =
      validColors.length +
      " colors detected. Confirm only colors available in your stock.";

    showMessage("Product colors detected successfully.", "success");

  } catch (error) {
    console.error("AI product color detection error:", error);

    status.textContent = "Color detection could not be completed.";

    showMessage(
      getErrorMessage(error),
      "error"
    );

  } finally {
    button.disabled = false;
    button.textContent = "AI Detect Colors";
  }
}
 
  // -----------------------------------------------------
  // ADD SELLER PRODUCT
  // -----------------------------------------------------

  async function addSellerProduct(form) {
    if (!currentSeller || !sellerSubscriptionIsActive()) {
      showMessage(
        "An approved seller account with an active subscription is required.",
        "error"
      );
      return;
    }

    const data = new FormData(form);

    const name = String(
      data.get("name") || ""
    ).trim();

    const description = String(
      data.get("description") || ""
    ).trim();

    const price = safeNumber(data.get("price_eur"), -1);
    const stock = safeNumber(data.get("stock"), -1);

    const category = String(
      data.get("category") || ""
    ).trim();

    const sizeType = String(data.get("size_type") || "none");
    const allowedSizeList = sizeType === "shoes"
      ? SHOE_SIZES
      : sizeType === "clothing"
        ? FASHION_SIZES
        : [];
    const sizes = [...new Set(
      data.getAll("sizes")
        .map(value => String(value).trim())
        .filter(value => allowedSizeList.includes(value))
    )];

    if (sizeType !== "none" && !sizes.length) {
      showMessage("Select at least one available size, or choose No size selection.", "error");
      return;
    }

    // Read confirmed AI colors directly from the live form controls.
    // Keep the draft as a fallback in case the dashboard re-renders the form.
    const colorContainer = document.getElementById(
      "gm-product-color-checkboxes"
    );

    // Read every checked color in the Add Product form, including
    // the manual color choices outside the AI color container.
    const checkedColorInputs = Array.from(
      form.querySelectorAll('input[name="colors"]:checked')
    );

    const submittedColors = checkedColorInputs
      .map(input => String(input.value || "").trim())
      .filter(Boolean);

    const draftColors = Array.isArray(sellerProductDraft?.colors)
      ? sellerProductDraft.colors
          .map(color => String(color || "").trim())
          .filter(Boolean)
      : [];

    const colors = [
      ...new Map(
        (submittedColors.length ? submittedColors : draftColors)
          .map(color => [color.toLowerCase(), color])
      ).values()
    ];

    const files = Array.from(
      form.querySelector('[name="images"]')?.files || []
    );

    const colorImageInputs = Array.from(
      (colorContainer || form).querySelectorAll("[data-color-image]")
    );

    const videoFile =
      form.querySelector('[name="video"]')?.files?.[0] || null;

    // Validate required fields
    if (!name || price <= 0 || stock < 0 || !category) {
      showMessage(
        "Please complete all required product fields correctly.",
        "error"
      );
      return;
    }

    // Validate images
    if (files.length > 20) {
      showMessage(
        "You can upload a maximum of 20 images.",
        "error"
      );
      return;
    }

    const allowedImageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    for (const file of files) {
      if (!allowedImageTypes.includes(file.type)) {
        showMessage(
          "Only JPG, PNG and WEBP images are allowed.",
          "error"
        );
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        showMessage(
          "Each image must be smaller than 5 MB.",
          "error"
        );
        return;
      }
    }

    // Validate optional video
    if (videoFile) {
      const allowedVideoTypes = [
        "video/mp4",
        "video/quicktime"
      ];

      if (!allowedVideoTypes.includes(videoFile.type)) {
        showMessage(
          "Only MP4 and MOV videos are allowed.",
          "error"
        );
        return;
      }

      if (videoFile.size > 30 * 1024 * 1024) {
        showMessage(
          "The product video must be smaller than 30 MB.",
          "error"
        );
        return;
      }
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Uploading product...");

    const uploadedImagePaths = [];
    const uploadedVideoPaths = [];
    const colorImages = {};

    try {
      const imageUrls = [];

      // Upload product images
      for (const file of files) {
        const safeName = file.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "-"
        );

        const path =
          `${currentUser.id}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase
          .storage
          .from("product-images")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false
          });

        if (uploadError) throw uploadError;

        uploadedImagePaths.push(path);

        const { data: publicUrlData } = supabase
          .storage
          .from("product-images")
          .getPublicUrl(path);

        if (publicUrlData?.publicUrl) {
          imageUrls.push(publicUrlData.publicUrl);
        }
      }

      // Link each selected color to one of the images already uploaded above.
      for (const input of colorImageInputs) {
        const colorName = String(input.dataset.colorName || "").trim();
        const selectedImage = String(input.value || "").trim();

        if (!selectedImage) continue;

        const imageIndex = Number(selectedImage);

        if (
          !colorName ||
          !Number.isInteger(imageIndex) ||
          imageIndex < 0 ||
          imageIndex >= imageUrls.length ||
          !colors.some(color => color.toLowerCase() === colorName.toLowerCase())
        ) continue;

        colorImages[colorName.toLowerCase()] = imageUrls[imageIndex];
      }

      // Upload optional product video
      let videoUrl = null;

      if (videoFile) {
        const safeVideoName = videoFile.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "-"
        );

        const videoPath =
          `${currentUser.id}/${Date.now()}-${safeVideoName}`;

        const { error: videoUploadError } = await supabase
          .storage
          .from("product-videos")
          .upload(videoPath, videoFile, {
            cacheControl: "3600",
            upsert: false
          });

        if (videoUploadError) throw videoUploadError;

        uploadedVideoPaths.push(videoPath);

        const { data: videoPublicUrlData } = supabase
          .storage
          .from("product-videos")
          .getPublicUrl(videoPath);

        videoUrl = videoPublicUrlData?.publicUrl || null;

        if (!videoUrl) {
          throw new Error("Could not generate product video URL.");
        }
      }

      // Create product record
      const product = {
        seller_id: currentSeller.id,
        name,
        name_en: name,
        description,
        description_en: description,
        price,
        price_eur: price,
        stock,
        category,
        sizes,
        colors,
        color_images: colorImages,
        image_url: imageUrls[0] || null,
        image_urls: imageUrls,
        video_url: videoUrl,
        weight_kg: 0.5,
        is_active: true,
        approval_status: "pending"
      };

      const { error } = await supabase
        .from("products")
        .insert(product);

      if (error) throw error;

      showMessage(
        "Product submitted successfully. It may require admin approval before appearing in the marketplace.",
        "success"
      );

      form.reset();
      sellerProductDraft = {
        name: "",
        description: "",
        price_eur: "",
        stock: "",
        category: "",
        colors: [],
        images: [],
        video: null
      };
      const preview = document.getElementById(
        "gm-product-image-preview"
      );

      if (preview) preview.innerHTML = "";

      await loadSellerProducts();
      await loadPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET add product error:",
        error
      );

      // Clean up uploaded images
      if (uploadedImagePaths.length) {
        const { error: cleanupError } = await supabase
          .storage
          .from("product-images")
          .remove(uploadedImagePaths);

        if (cleanupError) {
          console.error(
            "Product image cleanup error:",
            cleanupError
          );
        }
      }

      // Clean up uploaded video
      if (uploadedVideoPaths.length) {
        const { error: videoCleanupError } = await supabase
          .storage
          .from("product-videos")
          .remove(uploadedVideoPaths);

        if (videoCleanupError) {
          console.error(
            "Product video cleanup error:",
            videoCleanupError
          );
        }
      }

      showMessage(
        getErrorMessage(error),
        "error"
      );

    } finally {
      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // BULK IMPORT SELLER PRODUCTS (JSON)
  // -----------------------------------------------------

  async function bulkAddSellerProducts(form) {
    if (!currentSeller || !sellerSubscriptionIsActive()) {
      showMessage("An approved seller account with an active subscription is required.", "error");
      return;
    }

    const textarea = form.querySelector('[name="products_json"]');
    const button = form.querySelector('button[type="submit"]');
    let products;

    try {
      products = JSON.parse(textarea?.value || "");
    } catch (error) {
      showMessage("The JSON is not valid. Please check brackets, commas and quotation marks.", "error");
      return;
    }

    if (!Array.isArray(products) || products.length < 1 || products.length > 50) {
      showMessage("Enter a JSON list containing between 1 and 50 products.", "error");
      return;
    }

    const allowedCategories = ["Electronics", "Fashion", "Home & living", "Sports", "Other"];
    const rows = [];

    for (let index = 0; index < products.length; index++) {
      const item = products[index] || {};
      const name = String(item.name || "").trim();
      const description = String(item.description || "").trim();
      const price = safeNumber(item.price_eur, -1);
      const stock = safeNumber(item.stock, -1);
      const category = String(item.category || "").trim();
      const colors = Array.isArray(item.colors)
        ? [...new Set(item.colors.map(value => String(value).trim()).filter(Boolean))]
        : [];
      const imageUrls = Array.isArray(item.image_urls)
        ? [...new Set(item.image_urls.map(value => String(value).trim()).filter(Boolean))]
        : [];
      const weight = safeNumber(item.weight_kg, 0.5);

      if (!name || name.length > 180 || !description || description.length > 5000 ||
          price <= 0 || stock < 0 || !Number.isInteger(stock) ||
          !allowedCategories.includes(category) || weight <= 0) {
        showMessage("Product " + (index + 1) + " has missing or invalid name, description, price, stock, category or weight.", "error");
        return;
      }

      if (colors.length > 30 || imageUrls.length > 20 ||
          imageUrls.some(url => !/^https:\/\//i.test(url))) {
        showMessage("Product " + (index + 1) + " has too many colors/images or an image link that is not HTTPS.", "error");
        return;
      }

      rows.push({
        seller_id: currentSeller.id,
        name,
        name_en: name,
        description,
        description_en: description,
        price,
        price_eur: price,
        stock,
        category,
        colors,
        color_images: {},
        image_url: imageUrls[0] || null,
        image_urls: imageUrls,
        video_url: null,
        weight_kg: weight,
        is_active: true,
        approval_status: "pending"
      });
    }

    setButtonLoading(button, true, "Importing " + rows.length + " products...");

    try {
      const { error } = await supabase
        .from("products")
        .insert(rows);

      if (error) throw error;

      const importedCount = rows.length;
      showMessage(importedCount + " products submitted for admin approval.", "success");
      form.reset();
      await loadSellerProducts();
      await loadPublicProducts();
    } catch (error) {
      console.error("GLOBAL MARKET bulk product import error:", error);
      showMessage(getErrorMessage(error), "error");
    } finally {
      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // DELETE SELLER PRODUCT
  // -----------------------------------------------------

  async function deleteSellerProduct(productId) {
    if (!currentSeller) return;

    if (!confirm(
      "Are you sure you want to delete this product?"
    )) return;

    try {
      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", productId)
        .eq("seller_id", currentSeller.id);

      if (error) throw error;

      showMessage("Product deleted.", "success");

      await loadSellerProducts();
      await loadPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET delete seller product error:",
        error
      );

      showMessage(
        "This product may be linked to existing orders. Deactivate it instead. " +
        getErrorMessage(error),
        "error"
      );
    }
  }

  // -----------------------------------------------------
  // ACTIVATE / DEACTIVATE PRODUCT
  // -----------------------------------------------------

  async function setSellerProductActive(productId, active) {
    if (!currentSeller) return;

    if (active && !sellerSubscriptionIsActive()) {
      showMessage(
        "An active subscription is required to activate products.",
        "error"
      );
      return;
    }

    try {
      const { data, error } = await supabase
        .from("products")
        .update({ is_active: Boolean(active) })
        .eq("id", productId)
        .eq("seller_id", currentSeller.id)
        .select("id");

      if (error) throw error;

      if (!data?.length) {
        throw new Error("Product was not updated.");
      }

      showMessage(
        active ? "Product activated." : "Product deactivated.",
        "success"
      );

      await loadSellerProducts();
      await loadPublicProducts();

    } catch (error) {
      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // MARK PRODUCT SOLD OUT
  // -----------------------------------------------------

  async function markSellerProductSoldOut(productId) {
    if (!currentSeller) return;

    try {
      const { data, error } = await supabase
        .from("products")
        .update({ stock: 0 })
        .eq("id", productId)
        .eq("seller_id", currentSeller.id)
        .select("id");

      if (error) throw error;

      if (!data?.length) {
        throw new Error("Product was not updated.");
      }

      showMessage(
        "Product marked as sold out.",
        "success"
      );

      await loadSellerProducts();
      await loadPublicProducts();

    } catch (error) {
      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // EDIT SELLER PRODUCT
  // -----------------------------------------------------


  async function editSellerProduct(productId) {
    if (!currentSeller) return;

    try {
      const { data: product, error } = await supabase
        .from("products")
        .select("*")
        .eq("id", productId)
        .eq("seller_id", currentSeller.id)
        .single();

      if (error) throw error;

      document.getElementById("gm-edit-product-modal")?.remove();

      const images = getProductImages(product);
      const colors = Array.isArray(product.colors) ? product.colors : [];
      const savedSizes = Array.isArray(product.sizes) ? product.sizes : [];
      const sizeType = savedSizes.some(size => /^EU\s*\d+/i.test(String(size))) ? "shoes" : (savedSizes.length || isFashionProduct(product)) && !isShoeProduct(product) ? "clothing" : isShoeProduct(product) ? "shoes" : "none";
      const sizeChoices = (type, choices) => choices.map(size => '<label style="display:inline-flex;align-items:center;gap:4px;padding:6px 8px;border:1px solid #dce5df;border-radius:7px;margin:3px;font-size:13px;"><input type="checkbox" name="sizes" value="' + escapeHTML(size) + '"' + (savedSizes.includes(size) ? " checked" : "") + '>' + escapeHTML(type === "shoes" ? size.replace("EU ", "") : size) + '</label>').join("");
      const modal = document.createElement("div");
      modal.id = "gm-edit-product-modal";
      modal.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:14px;";

      const categoryOptions = ["Electronics", "Fashion", "Home & living", "Sports", "Other"];
      const selectedCategory = categoryOptions.includes(product.category) ? product.category : "Other";

      modal.innerHTML =
        '<section style="background:#fff;color:#17231e;width:100%;max-width:620px;max-height:92vh;overflow:auto;border-radius:14px;padding:20px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;"><h3>Edit Product</h3><button type="button" data-action="close-edit-product-modal" style="font-size:24px;">×</button></div>' +
          '<form id="gm-edit-product-form" data-product-id="' + escapeHTML(product.id) + '" style="display:grid;gap:10px;">' +
            '<label>Product name<input name="name" required maxlength="180" value="' + escapeHTML(product.name || "") + '" style="width:100%;padding:10px;"></label>' +
            '<label>Description<textarea name="description" rows="4" style="width:100%;padding:10px;">' + escapeHTML(product.description || product.description_en || "") + '</textarea></label>' +
            '<label>Price (EUR)<input name="price_eur" type="number" min="0.01" step="0.01" required value="' + safeNumber(product.price_eur ?? product.price) + '" style="width:100%;padding:10px;"></label>' +
            '<label>Available stock<input name="stock" type="number" min="0" step="1" required value="' + safeNumber(product.stock) + '" style="width:100%;padding:10px;"></label>' +
            '<label>Category<select name="category" required style="width:100%;padding:10px;">' +
              categoryOptions.map(function(option) { return '<option value="' + escapeHTML(option) + '"' + (option === selectedCategory ? " selected" : "") + '>' + escapeHTML(option) + '</option>'; }).join("") +
            '</select></label>' +
             '<label>Size type<select name="size_type" style="width:100%;padding:10px;"><option value="none"' + (sizeType === "none" ? " selected" : "") + '>No size selection</option><option value="clothing"' + (sizeType === "clothing" ? " selected" : "") + '>Clothing sizes</option><option value="shoes"' + (sizeType === "shoes" ? " selected" : "") + '>Shoe sizes (EU)</option></select></label>' +
             '<div id="gm-edit-clothing-sizes" style="display:' + (sizeType === "clothing" ? "block" : "none") + ';padding:8px;border:1px solid #e1e8e3;border-radius:8px;"><strong>Clothing sizes</strong><div>' + sizeChoices("clothing", FASHION_SIZES) + '</div></div>' +
             '<div id="gm-edit-shoe-sizes" style="display:' + (sizeType === "shoes" ? "block" : "none") + ';padding:8px;border:1px solid #e1e8e3;border-radius:8px;"><strong>Shoe sizes (EU)</strong><div>' + sizeChoices("shoes", SHOE_SIZES) + '</div></div>' +
             '<small>Only selected sizes will be shown to customers.</small>' +
            '<label>Available colors (separate with commas)<textarea name="colors" rows="2" style="width:100%;padding:10px;">' + escapeHTML(colors.join(", ")) + '</textarea></label>' +
            '<strong>Current photos</strong><div style="display:flex;flex-wrap:wrap;gap:8px;">' +
              (images.length ? images.map(function(url, index) { return '<div><img src="' + escapeHTML(url) + '" alt="Product photo ' + (index + 1) + '" style="width:78px;height:78px;object-fit:cover;border-radius:8px;"><small>Photo ' + (index + 1) + '</small></div>'; }).join("") : "<small>No photos uploaded.</small>") +
            '</div>' +
            '<label>Add more photos (optional)<input type="file" name="new_images" accept="image/jpeg,image/png,image/webp" multiple style="width:100%;padding:8px;"></label>' +
            '<small>Choose the photo that belongs to each color below. Existing photos are kept; new photos are added. Maximum 20 photos total.</small>' +
            '<div id="gm-edit-color-mappings" style="display:grid;gap:8px;"></div>' +
            '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px;"><button type="button" data-action="close-edit-product-modal">Cancel</button><button type="submit" style="background:#147d62;color:white;padding:11px 18px;border:0;border-radius:8px;">Save Changes</button></div>' +
          '</form></section>';

      document.body.appendChild(modal);

      const editForm = modal.querySelector("#gm-edit-product-form");
      const colorField = editForm.elements.colors;
      const photoField = editForm.elements.new_images;
      const mappingBox = modal.querySelector("#gm-edit-color-mappings");

       const sizeTypeField = editForm.elements.size_type;
       const clothingSizeBox = modal.querySelector("#gm-edit-clothing-sizes");
       const shoeSizeBox = modal.querySelector("#gm-edit-shoe-sizes");
       sizeTypeField.addEventListener("change", function() {
         clothingSizeBox.style.display = sizeTypeField.value === "clothing" ? "block" : "none";
         shoeSizeBox.style.display = sizeTypeField.value === "shoes" ? "block" : "none";
       });

      function renderEditColorMappings() {
        const colorNames = [...new Set(String(colorField.value || "").split(",").map(value => value.trim()).filter(Boolean))];
        const newPhotos = Array.from(photoField.files || []);
        const photoOptions = images.map(function(url, index) {
          return '<option value="' + index + '">Current photo ' + (index + 1) + '</option>';
        }).join("") + newPhotos.map(function(file, index) {
          return '<option value="' + (images.length + index) + '">New photo: ' + escapeHTML(file.name) + '</option>';
        }).join("");

        mappingBox.innerHTML = colorNames.length
          ? '<strong>Photo for each color</strong>' + colorNames.map(function(color) {
              return '<label style="display:grid;gap:4px;">' + escapeHTML(color) +
                '<select data-edit-color-map="' + escapeHTML(color) + '" style="width:100%;padding:9px;">' +
                '<option value="">Use default product photo</option>' + photoOptions + '</select></label>';
            }).join("")
          : '<small>No colors entered.</small>';

        colorNames.forEach(function(color) {
          const select = Array.from(mappingBox.querySelectorAll("[data-edit-color-map]"))
            .find(function(item) { return item.dataset.editColorMap.toLowerCase() === color.toLowerCase(); });
          const oldKey = Object.keys(product.color_images || {}).find(function(key) {
            return key.toLowerCase() === color.toLowerCase();
          });
          const oldUrl = oldKey ? product.color_images[oldKey] : "";
          const oldIndex = images.indexOf(oldUrl);
          if (select && oldIndex >= 0) select.value = String(oldIndex);
        });
      }

      colorField.addEventListener("input", renderEditColorMappings);
      photoField.addEventListener("change", renderEditColorMappings);
      renderEditColorMappings();
    } catch (error) {
      console.error("GLOBAL MARKET edit product error:", error);
      showMessage(getErrorMessage(error), "error");
    }
  }

  async function saveSellerProductEdit(form) {
    if (!currentSeller || !currentUser) return;

    const productId = form.dataset.productId;
    const name = String(form.elements.name.value || "").trim();
    const description = String(form.elements.description.value || "").trim();
    const price = safeNumber(form.elements.price_eur.value, -1);
    const stock = safeNumber(form.elements.stock.value, -1);
    const category = String(form.elements.category.value || "").trim();
    const colors = [...new Set(String(form.elements.colors.value || "").split(",").map(value => value.trim()).filter(Boolean))];
     const sizeType = String(form.elements.size_type.value || "none");
     const sizes = sizeType === "none" ? [] : [...new Set(Array.from(form.querySelectorAll('input[name="sizes"]:checked')).map(input => String(input.value).trim()).filter(Boolean))];
    const files = Array.from(form.elements.new_images.files || []);
    const button = form.querySelector('button[type="submit"]');
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!name || price <= 0 || stock < 0 || !category) {
      showMessage("Please enter a valid name, price, stock and category.", "error");
      return;
    }

    for (const file of files) {
      if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
        showMessage("Photos must be JPG, PNG or WEBP and smaller than 5 MB each.", "error");
        return;
      }
    }

    setButtonLoading(button, true, "Saving changes...");
    const uploadedPaths = [];

    try {
      const { data: product, error: fetchError } = await supabase
        .from("products")
        .select("*")
        .eq("id", productId)
        .eq("seller_id", currentSeller.id)
        .single();

      if (fetchError) throw fetchError;

      const imageUrls = getProductImages(product);
      if (imageUrls.length + files.length > 20) {
        throw new Error("A maximum of 20 product photos is allowed.");
      }

      for (const file of files) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
        const path = currentUser.id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "-" + safeName;

        const { error: uploadError } = await supabase.storage
          .from("product-images")
          .upload(path, file, { cacheControl: "3600", upsert: false });

        if (uploadError) throw uploadError;
        uploadedPaths.push(path);

        const { data: publicUrlData } = supabase.storage
          .from("product-images")
          .getPublicUrl(path);

        if (!publicUrlData?.publicUrl) throw new Error("Could not create a public photo URL.");
        imageUrls.push(publicUrlData.publicUrl);
      }

      const colorImages = {};

      colors.forEach(function(color) {
        const select = Array.from(form.querySelectorAll("[data-edit-color-map]"))
          .find(function(item) { return item.dataset.editColorMap.toLowerCase() === color.toLowerCase(); });
        const selectedIndex = select && select.value !== "" ? Number(select.value) : -1;

        if (Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < imageUrls.length) {
          colorImages[color.toLowerCase()] = imageUrls[selectedIndex];
        }
      });

      const update = {
        name: name,
        name_en: name,
        description: description,
        description_en: description,
        price: price,
        price_eur: price,
        stock: stock,
        category: category,
        colors: colors,
         sizes: sizes,
        color_images: colorImages,
        image_url: imageUrls[0] || null,
        image_urls: imageUrls
      };

      const { data: updatedRows, error: updateError } = await supabase
        .from("products")
        .update(update)
        .eq("id", productId)
        .eq("seller_id", currentSeller.id)
        .select("id");

      if (updateError) throw updateError;
      if (!updatedRows?.length) throw new Error("Product update was not confirmed. Check seller permissions.");

      showMessage("Product details, sizes, colors and photos updated.", "success");
      document.getElementById("gm-edit-product-modal")?.remove();
      await loadSellerProducts();
      await loadPublicProducts();

    } catch (error) {
      console.error("GLOBAL MARKET save product edit error:", error);

      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage
          .from("product-images")
          .remove(uploadedPaths);
        if (cleanupError) console.error("Product photo cleanup error:", cleanupError);
      }

      showMessage(getErrorMessage(error), "error");
    } finally {
      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // SELLER SHIPPING RATES
  // -----------------------------------------------------

  async function loadSellerShippingRates() {
    const container = document.getElementById(
      "gm-seller-shipping-rates"
    );

    if (!container || !currentSeller) return;

    try {
      const { data, error } = await supabase
        .from("shipping_rates")
        .select("*")
        .eq("seller_id", currentSeller.id)
        .order("country_code")
        .order("min_weight_kg");

      if (error) throw error;

      container.innerHTML = (data || []).length
        ? data.map(rate => `
            <article class="gm-card">

              <strong>
                ${escapeHTML(rate.country_code)}
              </strong>

              <p>
                Weight:
                ${safeNumber(rate.min_weight_kg)}–
                ${safeNumber(rate.max_weight_kg)} kg
              </p>

              <p>
                Fee:
                ${money(rate.shipping_fee_eur)}
              </p>

              <p>
                Delivery:
                ${safeNumber(rate.delivery_days)} days
              </p>

              <button
                type="button"
                data-action="delete-shipping-rate"
                data-rate-id="${escapeHTML(rate.id)}">
                Delete Rate
              </button>

            </article>
          `).join("")
        : "<p>No shipping rates configured.</p>";

    } catch (error) {
      console.error(
        "GLOBAL MARKET shipping rates error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load shipping rates.</p>";
    }
  }

  async function saveSellerShippingRate(form) {
    if (!currentSeller || !sellerSubscriptionIsActive()) {
      showMessage(
        "An active seller subscription is required.",
        "error"
      );
      return;
    }

    const data = new FormData(form);

    const countryCode = String(
      data.get("country_code") || ""
    ).trim().toUpperCase();

    const minWeight = safeNumber(
      data.get("min_weight_kg"),
      -1
    );

    const maxWeight = safeNumber(
      data.get("max_weight_kg"),
      -1
    );

    const fee = safeNumber(
      data.get("shipping_fee_eur"),
      -1
    );

    const days = safeNumber(
      data.get("delivery_days"),
      -1
    );

    if (
      !/^[A-Z]{2}$/.test(countryCode) ||
      minWeight < 0 ||
      maxWeight <= minWeight ||
      fee < 0 ||
      days < 1 ||
      !Number.isInteger(days)
    ) {
      showMessage(
        "Please enter valid shipping information.",
        "error"
      );
      return;
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Saving...");

    try {
      const { error } = await supabase
        .from("shipping_rates")
        .insert({
          seller_id: currentSeller.id,
          country_code: countryCode,
          min_weight_kg: minWeight,
          max_weight_kg: maxWeight,
          shipping_fee_eur: fee,
          delivery_days: days
        });

      if (error) throw error;

      showMessage(
        "Shipping rate saved.",
        "success"
      );

      form.reset();

      await loadSellerShippingRates();

    } catch (error) {
      showMessage(getErrorMessage(error), "error");

    } finally {
      setButtonLoading(button, false);
    }
  }

  async function deleteSellerShippingRate(rateId) {
    if (!currentSeller) return;

    if (!confirm("Delete this shipping rate?")) return;

    try {
      const { error } = await supabase
        .from("shipping_rates")
        .delete()
        .eq("id", rateId)
        .eq("seller_id", currentSeller.id);

      if (error) throw error;

      showMessage(
        "Shipping rate deleted.",
        "success"
      );

      await loadSellerShippingRates();

    } catch (error) {
      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // SELLER REVIEWS
  // -----------------------------------------------------

  async function loadSellerReviews() {
    const container = document.getElementById(
      "gm-seller-reviews"
    );

    if (!container || !currentSeller) return;

    try {
      const { data: products, error: productsError } =
        await supabase
          .from("products")
          .select("id,name")
          .eq("seller_id", currentSeller.id);

      if (productsError) throw productsError;

      const productIds = (products || []).map(
        product => product.id
      );

      if (!productIds.length) {
        container.innerHTML =
          "<p>No product reviews yet.</p>";
        return;
      }

      const productNames = {};

      (products || []).forEach(product => {
        productNames[product.id] = product.name;
      });

      const { data: reviews, error } = await supabase
        .from("product_reviews")
        .select("*")
        .in("product_id", productIds)
        .eq("moderation_status", "approved")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!reviews?.length) {
        container.innerHTML =
          "<p>No approved reviews yet.</p>";
        return;
      }

      container.innerHTML = reviews.map(review => `
        <article class="gm-card">

          <h4>
            ${escapeHTML(
              productNames[review.product_id] || "Product"
            )}
          </h4>

          <p>
            Customer:
            ${escapeHTML(review.buyer_name || "Customer")}
          </p>

          <p>
            Rating:
            ${"★".repeat(
              Math.max(
                0,
                Math.min(5, safeNumber(review.rating))
              )
            )}
          </p>

          <p>${escapeHTML(review.comment || "")}</p>

          ${
            review.seller_reply
              ? `
                <p>
                  Your reply:
                  ${escapeHTML(review.seller_reply)}
                </p>
              `
              : `
                <form
                  class="gm-seller-reply-form"
                  data-review-id="${escapeHTML(review.id)}">

                  <textarea
                    name="reply"
                    required
                    maxlength="2000"
                    placeholder="Write a reply..."></textarea>

                  <button type="submit">
                    Reply to Review
                  </button>
                </form>
              `
          }

        </article>
      `).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller reviews error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load reviews.</p>";
    }
  }

  async function submitSellerReviewReply(form) {
    if (!currentSeller) return;

    const reviewId = form.dataset.reviewId;

    const data = new FormData(form);

    const reply = String(
      data.get("reply") || ""
    ).trim();

    if (!reviewId || !reply || reply.length > 2000) {
      showMessage(
        "Please enter a valid reply.",
        "error"
      );
      return;
    }

    const button = form.querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Sending...");

    try {
      const { error } = await supabase.rpc(
        "gm_seller_reply_product_review",
        {
          p_review_id: reviewId,
          p_reply: reply
        }
      );

      if (error) throw error;

      showMessage(
        "Your reply has been saved.",
        "success"
      );

      await loadSellerReviews();

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller reply error:",
        error
      );

      showMessage(getErrorMessage(error), "error");

      setButtonLoading(button, false);
    }
  }

  // -----------------------------------------------------
  // SELLER ORDERS
  // -----------------------------------------------------

  async function loadSellerOrders() {
    const container = document.getElementById(
      "gm-seller-orders"
    );

    if (!container || !currentSeller) return;

    try {
      const { data: products, error: productsError } =
        await supabase
          .from("products")
          .select("id,name")
          .eq("seller_id", currentSeller.id);

      if (productsError) throw productsError;

      const productIds = (products || []).map(
        product => product.id
      );

      if (!productIds.length) {
        container.innerHTML = "<p>No seller orders yet.</p>";
        return;
      }

      const productNames = {};

      (products || []).forEach(product => {
        productNames[product.id] = product.name;
      });

      const { data: items, error: itemsError } =
        await supabase
          .from("order_items")
          .select("*")
          .in("product_id", productIds);

      if (itemsError) throw itemsError;

      const orderIds = [
        ...new Set((items || []).map(item => item.order_id))
      ];

      if (!orderIds.length) {
        container.innerHTML = "<p>No seller orders yet.</p>";
        return;
      }

      const { data: orders, error: ordersError } =
        await supabase
          .from("orders")
          .select("id,status,created_at,total,recipient_name,city,country")
          .in("id", orderIds)
          .order("created_at", { ascending: false });

      if (ordersError) throw ordersError;

      container.innerHTML = (orders || []).map(order => {
        const ownItems = (items || []).filter(
          item => String(item.order_id) === String(order.id)
        );

        return `
          <article class="gm-card">

            <div class="gm-row">
              <strong>
                Order #${escapeHTML(String(order.id).slice(0, 8))}
              </strong>

              <span class="gm-status">
                ${escapeHTML(order.status || "pending")}
              </span>
            </div>

            <p>
              Date:
              ${escapeHTML(
                new Date(order.created_at).toLocaleString()
              )}
            </p>

            <p>
              Customer:
              ${escapeHTML(order.recipient_name || "Customer")}
            </p>

            <p>
              Destination:
              ${escapeHTML(order.city || "")},
              ${escapeHTML(order.country || "")}
            </p>

            <h4>Your items in this order</h4>

                        ${ownItems.map(item => `
              <div class="gm-order-item">

                <p>
                  <strong>
                    ${escapeHTML(
                      productNames[item.product_id] || "Product"
                    )}
                  </strong>
                  × ${safeNumber(item.quantity)}
                </p>

                ${
                  item.size
                    ? `<p>Size: ${escapeHTML(item.size)}</p>`
                    : ""
                }

                ${
                  item.color
                    ? `<p>Color: ${escapeHTML(item.color)}</p>`
                    : ""
                }

              </div>
            `).join("")}

          </article>
        `;
      }).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller orders error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load seller orders.</p>";
    }
  }

  // =====================================================
  // END OF PART 4
  // PART 5 CONTINUES WITH ADMIN, EVENT HANDLERS,
  // STARTUP AND STRIPE RETURN HANDLING
  // =====================================================

  // =====================================================
  // GLOBAL MARKET — PART 5/5
  // ADMIN, FLOATING MENUS, EVENTS AND STARTUP
  // =====================================================

 
function closeFloatingPanels() {
  document.querySelectorAll(
    ".gm-floating-window"
  ).forEach(panel => {
    panel.classList.remove("open", "gm-mobile-portal");
    panel.style.display = "none";

    // Restore the panel's original inline styles and dashboard position.
    if (panel.__gmOriginalStyleAttribute === null) {
      panel.removeAttribute("style");
    } else if (panel.__gmOriginalStyleAttribute !== undefined) {
      panel.setAttribute("style", panel.__gmOriginalStyleAttribute);
    }
    delete panel.__gmOriginalStyleAttribute;

    if (panel.__gmOriginalParent) {
      const parent = panel.__gmOriginalParent;
      const next = panel.__gmOriginalNextSibling;
      if (next && next.parentNode === parent) {
        parent.insertBefore(panel, next);
      } else {
        parent.appendChild(panel);
      }
      delete panel.__gmOriginalParent;
      delete panel.__gmOriginalNextSibling;
    }
  });

  document.querySelectorAll(
    "[data-panel]"
  ).forEach(button => {
    button.classList.remove("active");
  });

  // Remove the mobile overlay backdrop and restore page scrolling.
  document.querySelector(
    ".gm-product-modal-backdrop"
  )?.remove();

  if (document.body.__gmPreviousOverflow !== undefined) {
    document.body.style.overflow = document.body.__gmPreviousOverflow;
    delete document.body.__gmPreviousOverflow;
  }

  gmActiveFloatingPanel = null;
}


function toggleFloatingPanel(panelName, button = null) {
  const panel = document.querySelector(
    `[data-floating-panel="${panelName}"]`
  );

  if (!panel) {
    console.error(
      "GLOBAL MARKET: Panel not found:",
      panelName
    );
    return;
  }

  const isAlreadyOpen =
    panel.classList.contains("open");

  closeFloatingPanels();

  if (isAlreadyOpen) {
    // Closing the Seller Dashboard summary returns to the public products page.
    if (panelName === "seller-summary") {
      app.innerHTML = "";
      setAccountPageVisibility(false);
      document.getElementById("gm-seller-top-menu")?.remove();
      document.getElementById("gm-buyer-top-menu")?.remove();
      document.getElementById("marketplace")?.scrollIntoView({
        behavior: "smooth"
      });
    }
    return;
  }

  // On phones, every dashboard section opens as a true modal overlay.
  const isMobileOverlay =
    window.matchMedia("(max-width: 700px)").matches;

  if (isMobileOverlay) {
    panel.__gmOriginalParent = panel.parentNode;
    panel.__gmOriginalNextSibling = panel.nextSibling;
    panel.__gmOriginalStyleAttribute = panel.getAttribute("style");
    panel.classList.add("gm-mobile-portal");

    // Put the panel directly under body to avoid dashboard layout positioning.
    document.body.appendChild(panel);

    Object.assign(panel.style, {
      display: "block",
      position: "fixed",
      top: "calc(env(safe-area-inset-top, 0px) + 10px)",
      left: "50%",
      right: "auto",
      bottom: "auto",
      transform: "translateX(-50%)",
      width: "calc(100vw - 24px)",
      maxWidth: "720px",
      maxHeight: "calc(100dvh - env(safe-area-inset-top, 0px) - 20px)",
      overflowY: "auto",
      overscrollBehavior: "contain",
      WebkitOverflowScrolling: "touch",
      margin: "0",
      zIndex: "1000001",
      boxSizing: "border-box"
    });

    // Match Add Product behavior: dim the page behind every open section.
    const backdrop = document.createElement("div");
    backdrop.className = "gm-product-modal-backdrop";
    backdrop.addEventListener("click", closeFloatingPanels);
    document.body.appendChild(backdrop);

    document.body.__gmPreviousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }

  panel.style.display = "block";
  panel.classList.add("open");

  gmActiveFloatingPanel = panelName;

  const matchingButton = button ||
    document.querySelector(
      `[data-panel="${panelName}"]`
    );

  matchingButton?.classList.add("active");

  console.log(
    "GLOBAL MARKET: Panel opened:",
    panelName
  );
}


  // -----------------------------------------------------
  // ADMIN DASHBOARD
  // -----------------------------------------------------

  async function adminScreen() {
    setAccountPageVisibility(true);
    app.innerHTML = `
      ${header("Admin Dashboard")}

      <section class="gm-panel">

        <div class="gm-row">
          <div>
            <h2>Administration</h2>
            <p>Manage GLOBAL MARKET operations.</p>
          </div>

          <button
            type="button"
            data-action="logout"
            class="gm-button secondary">
            Sign Out
          </button>
        </div>

        <nav class="gm-floating-dock"
          aria-label="Admin dashboard menu">

          <button
            type="button"
            class="gm-dock-button"
            data-action="toggle-panel"
            data-panel="admin-orders">
            Orders
          </button>

          <button
            type="button"
            class="gm-dock-button"
            data-action="toggle-panel"
            data-panel="admin-sellers">
            Sellers
          </button>

          <button
            type="button"
            class="gm-dock-button"
            data-action="toggle-panel"
            data-panel="admin-products">
            Products
          </button>

          <button
            type="button"
            class="gm-dock-button"
            data-action="toggle-panel"
            data-panel="admin-reviews">
            Reviews
          </button>

        </nav>

        <div class="gm-floating-window"
          data-floating-panel="admin-orders">

          <div class="gm-floating-window-header">
            <h3>Order Management</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">×</button>
          </div>

          <div id="gm-admin-orders">
            <p>Loading orders...</p>
          </div>
        </div>

        <div class="gm-floating-window"
          data-floating-panel="admin-sellers">

          <div class="gm-floating-window-header">
            <h3>Seller Management</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">×</button>
          </div>

          <div id="gm-admin-sellers">
            <p>Loading sellers...</p>
          </div>
        </div>

        <div class="gm-floating-window"
          data-floating-panel="admin-products">

          <div class="gm-floating-window-header">
            <h3>Product Management</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">×</button>
          </div>

          <div id="gm-admin-products">
            <p>Loading products...</p>
          </div>
        </div>

        <div class="gm-floating-window"
          data-floating-panel="admin-reviews">

          <div class="gm-floating-window-header">
            <h3>Review Moderation</h3>

            <button
              type="button"
              class="gm-floating-close"
              data-action="close-floating-panel">×</button>
          </div>

          <div id="gm-admin-reviews">
            <p>Loading reviews...</p>
          </div>
        </div>

           </section>
    `;
    // Load every admin section after the dashboard is rendered.
    // This includes reviews, which otherwise remain stuck on "Loading reviews...".
    await loadAdminDashboardData();
  }

  // -----------------------------------------------------
  // ADMIN ORDERS
  // -----------------------------------------------------

  async function loadAdminOrders() {
    const container = document.getElementById(
      "gm-admin-orders"
    );

    if (!container) return;

    container.innerHTML = "<p>Loading orders...</p>";

    try {
      const { data: orders, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!orders?.length) {
        container.innerHTML = "<p>No orders found.</p>";
        return;
      }

      container.innerHTML = orders.map(order => `
        <article class="gm-card">

          <div class="gm-row">
            <strong>
              Order #${escapeHTML(String(order.id).slice(0, 8))}
            </strong>

            <span class="gm-status">
              ${escapeHTML(order.status || "pending")}
            </span>
          </div>

          <p>
            Date:
            ${escapeHTML(
              new Date(order.created_at).toLocaleString()
            )}
          </p>

          <p>
            Total:
            ${money(order.total)}
          </p>

          <p>
            Buyer:
            ${escapeHTML(
              order.recipient_name || order.buyer_id || "Customer"
            )}
          </p>

          <p>
            Delivery:
            ${escapeHTML(order.city || "")},
            ${escapeHTML(order.country || "")}
          </p>

          <label>Update Status</label>

          <select
            data-order-status="${escapeHTML(order.id)}">

            ${ORDER_STATUSES.map(status => `
              <option
                value="${status}"
                ${order.status === status ? "selected" : ""}>
                ${status}
              </option>
            `).join("")}

          </select>

          <button
            type="button"
            data-action="update-order-status"
            data-order-id="${escapeHTML(order.id)}">
            Save Status
          </button>

          ${
            ["pending", "confirmed", "processing"].includes(
              order.status
            )
              ? `
                <button
                  type="button"
                  data-action="cancel-order"
                  data-order-id="${escapeHTML(order.id)}">
                  Cancel Order
                </button>
              `
              : ""
          }

        </article>
      `).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET admin orders error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load orders.</p>";
    }
  }

  // -----------------------------------------------------
  // ADMIN UPDATE ORDER STATUS
  // -----------------------------------------------------

  async function updateOrderStatus(orderId) {
    const select = document.querySelector(
      `[data-order-status="${CSS.escape(String(orderId))}"]`
    );

    const status = select?.value;

    if (!ORDER_STATUSES.includes(status)) {
      showMessage("Invalid order status.", "error");
      return;
    }

    try {
      const { data, error } = await supabase
        .from("orders")
        .update({ status })
        .eq("id", orderId)
        .select("id");

      if (error) throw error;

      if (!data?.length) {
        throw new Error(
          "Order status was not updated. Check admin permissions."
        );
      }

      showMessage(
        "Order status updated.",
        "success"
      );

      await loadAdminOrders();

    } catch (error) {
      console.error(
        "GLOBAL MARKET update order status error:",
        error
      );

      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // ADMIN CANCEL ORDER
  // -----------------------------------------------------

  async function cancelOrder(orderId) {
    if (!confirm(
      "Are you sure you want to cancel this order?"
    )) return;

    try {
      const { error } = await supabase.rpc(
        "gm_admin_cancel_order_v1",
        {
          p_order_id: orderId
        }
      );

      if (error) throw error;

      showMessage(
        "Order cancelled.",
        "success"
      );

      await loadAdminOrders();

    } catch (error) {
      console.error(
        "GLOBAL MARKET cancel order error:",
        error
      );

      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // ADMIN SELLERS
  // -----------------------------------------------------

  async function loadAdminSellers() {
    const container = document.getElementById(
      "gm-admin-sellers"
    );

    if (!container) return;

    try {
      const { data: sellers, error } = await supabase
        .from("sellers")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!sellers?.length) {
        container.innerHTML = "<p>No seller applications.</p>";
        return;
      }

      container.innerHTML = sellers.map(seller => {
        const expiry =
          seller.subscription_expires_at ||
          seller.expires_at;

        return `
          <article class="gm-card">

            <h4>${escapeHTML(seller.store_name || "Store")}</h4>

            <p>Country: ${escapeHTML(seller.country || "")}</p>

            <p>
              Approval:
              ${seller.is_approved ? "Approved" : "Pending"}
            </p>

            <p>
              Subscription:
              ${escapeHTML(
                seller.subscription_status || "pending"
              )}
            </p>

            <p>
              Subscription expires:
              ${expiry
                ? escapeHTML(
                    new Date(expiry).toLocaleDateString()
                  )
                : "Not active"}
            </p>

            <p>
              Commission:
              ${safeNumber(seller.commission_rate, 3)}%
            </p>

            <p>
              Stripe Connect:
              ${escapeHTML(
                seller.stripe_onboarding_status || "not_started"
              )}
            </p>

            <p>
              Charges enabled:
              ${seller.stripe_charges_enabled ? "Yes" : "No"}
            </p>

            <p>
              Payouts enabled:
              ${seller.stripe_payouts_enabled ? "Yes" : "No"}
            </p>

            <div class="gm-row">

              <button
                type="button"
                data-action="seller-approval"
                data-seller-id="${escapeHTML(seller.id)}"
                data-approved="${seller.is_approved ? "false" : "true"}">
                ${seller.is_approved ? "Revoke Approval" : "Approve Seller"}
              </button>

              <button
                type="button"
                data-action="activate-seller"
                data-seller-id="${escapeHTML(seller.id)}">
                Activate Subscription
              </button>

              <button
                type="button"
                data-action="suspend-seller"
                data-seller-id="${escapeHTML(seller.id)}">
                Suspend Subscription
              </button>

            </div>

          </article>
        `;
      }).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET admin sellers error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load sellers.</p>";
    }
  }

  // -----------------------------------------------------
  // ADMIN SELLER APPROVAL
  // -----------------------------------------------------

  async function setSellerApproval(sellerId, approved) {
    try {
      const { error } = await supabase.rpc(
        "gm_admin_set_seller_approval",
        {
          p_seller_id: sellerId,
          p_approved: Boolean(approved)
        }
      );

      if (error) throw error;

      showMessage(
        approved ? "Seller approved." : "Seller approval revoked.",
        "success"
      );

      await loadAdminSellers();

    } catch (error) {
      console.error(
        "GLOBAL MARKET seller approval error:",
        error
      );

      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // ADMIN ACTIVATE SELLER SUBSCRIPTION
  // -----------------------------------------------------

  async function activateSeller(sellerId) {
    if (!confirm(
      "Activate this seller subscription?"
    )) return;

    try {
      const { error } = await supabase.rpc(
        "gm_admin_activate_seller_subscription",
        {
          p_seller_id: sellerId
        }
      );

      if (error) throw error;

      showMessage(
        "Seller subscription activated.",
        "success"
      );

      await loadAdminSellers();

    } catch (error) {
      console.error(
        "GLOBAL MARKET activate seller error:",
        error
      );

      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // ADMIN SUSPEND SELLER SUBSCRIPTION
  // -----------------------------------------------------

  async function suspendSeller(sellerId) {
    if (!confirm(
      "Suspend this seller subscription?"
    )) return;

    try {
      const { error } = await supabase.rpc(
        "gm_admin_suspend_seller_subscription",
        {
          p_seller_id: sellerId
        }
      );

      if (error) throw error;

      showMessage(
        "Seller subscription suspended.",
        "success"
      );

      await loadAdminSellers();

    } catch (error) {
      console.error(
        "GLOBAL MARKET suspend seller error:",
        error
      );

      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // ADMIN PRODUCTS - SOFT DELETE
  // -----------------------------------------------------

  async function loadAdminProducts() {
    const container = document.getElementById(
      "gm-admin-products"
    );

    if (!container) {
      console.warn("Admin products container not found.");
      return;
    }

    container.innerHTML = "<p>Loading products...</p>";

    try {
      console.log("ADMIN PRODUCTS: Loading started.");

      const { data: products, error } = await supabase
        .from("products")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (error) throw error;

      console.log("ADMIN PRODUCTS RESULT:", products);

      if (!Array.isArray(products) || products.length === 0) {
        container.innerHTML = "<p>No products found.</p>";
        return;
      }

      container.innerHTML = products.map(product => `
        <article class="gm-card">

          <h4>${escapeHTML(product.name || "Product")}</h4>

          <p>
            Price: ${money(product.price_eur ?? product.price)}
          </p>

          <p>
            Stock: ${safeNumber(product.stock)}
          </p>

          <p>
            Approval:
            ${escapeHTML(product.approval_status || "pending")}
          </p>

          <p>
            Visibility:
            ${product.is_active ? "Active" : "Inactive"}
          </p>

          ${
            product.approval_status !== "approved"
              ? `
                <button
                  type="button"
                  data-action="approve-product"
                  data-product-id="${escapeHTML(product.id)}">
                  Approve Product
                </button>
              `
              : ""
          }

          <button
            type="button"
            data-action="delete-admin-product"
            data-product-id="${escapeHTML(product.id)}">
            Delete Product
          </button>

        </article>
      `).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET admin products error:",
        error
      );

      container.innerHTML = `
        <p>
          Unable to load products:
          ${escapeHTML(error.message || "Unknown error")}
        </p>
      `;
    }
  }

   // -----------------------------------------------------
  // ADMIN APPROVE PRODUCT
  // -----------------------------------------------------

  async function approveProduct(productId) {
    try {
      if (!productId) {
        throw new Error("Product ID is missing.");
      }

      const { error } = await supabase.rpc(
        "gm_admin_set_product_approval",
        {
          p_product_id: productId,
          p_status: "approved"
        }
      );

      if (error) throw error;

      showMessage(
        "Product approved successfully.",
        "success"
      );

      await loadAdminProducts();
      await loadPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET approve product error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    }
  }

  // -----------------------------------------------------
  // ADMIN DELETE PRODUCT - SOFT DELETE
  // -----------------------------------------------------

  async function deleteAdminProduct(productId) {
    if (!confirm(
      "Remove this product from the store and admin list? Previous orders will be preserved."
    )) return;

    try {
      const { error } = await supabase
        .from("products")
        .update({
          deleted_at: new Date().toISOString(),
          is_active: false
        })
        .eq("id", productId);

      if (error) throw error;

      showMessage(
        "Product removed successfully. Previous orders are preserved.",
        "success"
      );

      await loadAdminProducts();
      await loadPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET admin delete product error:",
        error
      );

      showMessage(
        "Unable to remove this product. " +
        getErrorMessage(error),
        "error"
      );
    }
  }

  // -----------------------------------------------------
  // ADMIN REVIEW MODERATION
  // -----------------------------------------------------

  async function loadAdminReviews() {
    const container = document.getElementById(
      "gm-admin-reviews"
    );

    if (!container) return;

    try {
      const { data: reviews, error } = await supabase
        .from("product_reviews")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (!reviews?.length) {
        container.innerHTML = "<p>No reviews found.</p>";
        return;
      }

      const productIds = [
        ...new Set(
          reviews.map(review => review.product_id).filter(Boolean)
        )
      ];

      let productNames = {};

      if (productIds.length) {
        const { data: products, error: productsError } =
          await supabase
            .from("products")
            .select("id,name")
            .in("id", productIds);

        if (productsError) throw productsError;

        (products || []).forEach(product => {
          productNames[product.id] = product.name;
        });
      }

      container.innerHTML = reviews.map(review => `
        <article class="gm-card">

          <h4>
            ${escapeHTML(
              productNames[review.product_id] || "Product"
            )}
          </h4>

          <p>
            Customer:
            ${escapeHTML(review.buyer_name || "Customer")}
          </p>

          <p>
            Rating:
            ${safeNumber(review.rating)} / 5
          </p>

          <p>${escapeHTML(review.comment || "")}</p>

          <p>
            Moderation:
            ${escapeHTML(review.moderation_status || "pending")}
          </p>

          ${
            review.moderation_status !== "approved"
              ? `
                <button
                  type="button"
                  data-action="moderate-review"
                  data-review-id="${escapeHTML(review.id)}"
                  data-moderation="approved">
                  Approve Review
                </button>
              `
              : ""
          }

          ${
            review.moderation_status !== "rejected"
              ? `
                <button
                  type="button"
                  data-action="moderate-review"
                  data-review-id="${escapeHTML(review.id)}"
                  data-moderation="rejected">
                  Reject Review
                </button>
              `
              : ""
          }

        </article>
      `).join("");

    } catch (error) {
      console.error(
        "GLOBAL MARKET admin reviews error:",
        error
      );

      container.innerHTML =
        "<p>Unable to load reviews.</p>";
    }
  }

  async function moderateProductReview(reviewId, action) {
    if (!["approved", "rejected"].includes(action)) {
      showMessage("Invalid moderation action.", "error");
      return;
    }

    try {
      const { error } = await supabase.rpc(
        "gm_admin_moderate_product_review",
        {
          p_review_id: reviewId,
          p_status: action
        }
      );

      if (error) throw error;

      showMessage(
        `Review ${action}.`,
        "success"
      );

      await loadAdminReviews();
      await loadPublicReviewStats();
      renderPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET review moderation error:",
        error
      );

      showMessage(getErrorMessage(error), "error");
    }
  }

  // -----------------------------------------------------
  // LOAD ADMIN DASHBOARD DATA
  // -----------------------------------------------------

  async function loadAdminDashboardData() {
    await Promise.allSettled([
      loadAdminOrders(),
      loadAdminSellers(),
      loadAdminProducts(),
      loadAdminReviews()
    ]);
  }

  // -----------------------------------------------------
  // STRIPE RETURN HANDLING
  // -----------------------------------------------------

  async function handleStripeReturn() {
    const params = new URLSearchParams(
      window.location.search
    );

    const subscriptionSuccess =
      params.get("subscription") === "success" ||
      params.get("seller_subscription") === "success";

    const subscriptionCancelled =
      params.get("subscription") === "cancelled" ||
      params.get("seller_subscription") === "cancelled";

    const paymentSuccess =
      params.get("payment") === "success" ||
      params.get("checkout") === "success";

    const paymentCancelled =
      params.get("payment") === "cancelled" ||
      params.get("checkout") === "cancelled";

    if (
      !subscriptionSuccess &&
      !subscriptionCancelled &&
      !paymentSuccess &&
      !paymentCancelled
    ) {
      return;
    }

    if (subscriptionSuccess) {
      showMessage(
        "Subscription payment received. Your seller account is being updated.",
        "success"
      );

      if (currentUser) {
        await loadSellerDashboard();
      }
    }

    if (subscriptionCancelled) {
      showMessage(
        "Subscription payment was cancelled.",
        "info"
      );
    }

    if (paymentCancelled) {
      showMessage(
        "Payment was cancelled. Your cart has been kept.",
        "info"
      );
    }

    if (paymentSuccess) {
      let pending = null;

      try {
        pending = JSON.parse(
          localStorage.getItem(PENDING_ORDER_KEY) || "null"
        );
      } catch {
        pending = null;
      }

      if (!pending?.order_id || !currentUser) {
        showMessage(
          "Payment return received. Please check My Orders.",
          "info"
        );
        return;
      }

      let confirmed = false;

      for (let attempt = 0; attempt < 8; attempt++) {
        const { data: order, error } = await supabase
          .from("orders")
          .select("id,status,paid_at")
          .eq("id", pending.order_id)
          .eq("buyer_id", currentUser.id)
          .maybeSingle();

        if (!error && order?.paid_at) {
          confirmed = true;
          break;
        }

        await new Promise(resolve =>
          setTimeout(resolve, 2000)
        );
      }

      if (confirmed) {
        localStorage.removeItem(PENDING_ORDER_KEY);

        saveCart([]);

        showMessage(
          "Payment confirmed. Your order has been received.",
          "success"
        );

        await loadMyOrders();
        renderCart();
        renderFloatingCartButton();

      } else {
        showMessage(
          "Your payment is being confirmed. Your cart has been kept. Please refresh My Orders shortly.",
          "info"
        );
      }
    }

    // Remove processed Stripe parameters without reloading.
    const cleanUrl = new URL(window.location.href);

    [
      "subscription",
      "seller_subscription",
      "payment",
      "checkout"
    ].forEach(key => cleanUrl.searchParams.delete(key));

    window.history.replaceState(
      {},
      document.title,
      cleanUrl.pathname +
      cleanUrl.search +
      cleanUrl.hash
    );
  }

  // -----------------------------------------------------
  // ACTION HANDLER
  // -----------------------------------------------------

  async function handleAction(button, event) {
    const action = button?.dataset?.action;

    if (!action) return;

    try {
      switch (action) {

        case "show-login":
          authScreen();
          break;

        case "show-register":
          sellerSignupMode = false;
          registerScreen();
          break;

        case "show-password-reset":
          passwordResetScreen();
          break;

        case "logout":
          await signOut();
          break;

        case "become-seller":
          event.preventDefault();

          if (!currentUser) {
            sellerSignupMode = true;
            registerScreen();
            break;
          }

          try {
            await loadSellerDashboard();
          } catch (error) {
            console.error("Become a Seller error:", error);
            showMessage(getErrorMessage(error), "error");
          }
          break;

        case "open-seller-dashboard":
          await loadSellerDashboard();
          break;

        case "go-home":
          closeFloatingPanels();
          document.getElementById("home")?.scrollIntoView({
            behavior: "smooth"
          });
          break;

        case "go-marketplace":
          closeFloatingPanels();
          // Return from account/dashboard screens to the public storefront.
          app.innerHTML = "";
          setAccountPageVisibility(false);
          document.getElementById("gm-seller-top-menu")?.remove();
          document.getElementById("gm-buyer-top-menu")?.remove();
          document.getElementById("marketplace")?.scrollIntoView({
            behavior: "smooth"
          });
          break;

        case "go-categories":
          closeFloatingPanels();
          document.getElementById("categories")?.scrollIntoView({
            behavior: "smooth"
          });
          break;

        case "toggle-panel":
          toggleFloatingPanel(button.dataset.panel, button);
          break;

        case "close-floating-panel":
          closeFloatingPanels();
          break;

        case "open-product-details":
          openProductDetails(button.dataset.productId);
          break;

        case "keep-product-details-open":
          break;

        case "close-product-details":
          closeProductDetails();
          break;

        case "toggle-cart":
          toggleCart();
          break;

        case "close-cart":
          gmCartOpen = false;
          renderFloatingCartButton();
          break;

        case "checkout":
          await checkout();
          break;

        case "cancel-checkout":
          cancelCheckout();
          break;

        case "share-product":
          await shareProduct(button.dataset.productId);
          break;

        case "add-cart": {
          const detailsModal = button.closest("#gm-product-details-modal");
          const quantity = detailsModal
            ? safeNumber(detailsModal.dataset.quantity, 0)
            : 1;
          if (quantity <= 0) {
            showMessage("Select a quantity greater than zero.", "error");
            break;
          }
          addToCart(button.dataset.productId, quantity);
          break;
        }

        case "details-quantity-up":
        case "details-quantity-down": {
          const detailsModal = button.closest("#gm-product-details-modal");
          if (!detailsModal) break;

          const productId = detailsModal.querySelector("[data-product-id]")?.dataset.productId;
          const product = publicProducts.find(item => String(item.id) === String(productId));
          if (!product) break;

          const stock = Math.max(0, safeNumber(product.stock, 0));
          const current = Math.max(0, safeNumber(detailsModal.dataset.quantity, 0));
          const next = action === "details-quantity-up"
            ? Math.min(stock, current + 1)
            : Math.max(0, current - 1);

          detailsModal.dataset.quantity = String(next);
          const value = detailsModal.querySelector("#gm-details-quantity-value");
          if (value) value.textContent = String(next);
          const addButton = detailsModal.querySelector('[data-action="add-cart"]');
          if (addButton) addButton.disabled = next === 0;
          break;
        }

        case "remove-cart-item":
          removeFromCart(button.dataset.cartIndex);
          break;

        case "change-cart-quantity":
          changeCartQuantity(
            button.dataset.cartIndex,
            button.dataset.change
          );
          break;

        case "select-product-size":
          selectProductSize(button);
          break;

        case "select-product-color":
          selectProductColor(button);
          break;

        case "select-product-image":
          selectProductImage(button);
          break;

        case "open-product-image":
          if (button.closest("#gm-product-details-modal")) {
            openProductImage(button.dataset.productId, 0);
          } else {
            openProductDetails(button.dataset.productId);
          }
          break;

        case "close-lightbox":
          closeProductImage();
          break;

        case "next-lightbox-image":
          moveLightbox(1);
          break;

        case "previous-lightbox-image":
          moveLightbox(-1);
          break;

        // AI PRODUCT COLOR DETECTION
        case "detect-product-colors":
          await detectProductColors(button);
          break;

        case "seller-subscription":
          await startSellerSubscriptionCheckout();
          break;

        case "edit-seller-product":
          await editSellerProduct(button.dataset.productId);
          break;

        case "close-edit-product-modal":
          document.getElementById("gm-edit-product-modal")?.remove();
          break;

        case "delete-seller-product":
          await deleteSellerProduct(button.dataset.productId);
          break;

        case "toggle-seller-product":
          await setSellerProductActive(
            button.dataset.productId,
            button.dataset.active === "true"
          );
          break;

        case "mark-sold-out":
          await markSellerProductSoldOut(button.dataset.productId);
          break;

        case "delete-shipping-rate":
          await deleteSellerShippingRate(button.dataset.rateId);
          break;

        case "seller-approval":
          await setSellerApproval(
            button.dataset.sellerId,
            button.dataset.approved === "true"
          );
          break;

        case "activate-seller":
          await activateSeller(button.dataset.sellerId);
          break;

        case "suspend-seller":
          await suspendSeller(button.dataset.sellerId);
          break;

        case "approve-product":
          await approveProduct(button.dataset.productId);
          break;

        case "delete-admin-product":
          await deleteAdminProduct(button.dataset.productId);
          break;

        case "moderate-review":
          await moderateProductReview(
            button.dataset.reviewId,
            button.dataset.moderation
          );
          break;

        case "update-order-status":
          await updateOrderStatus(button.dataset.orderId);
          break;

        case "cancel-order":
          await cancelOrder(button.dataset.orderId);
          break;

        case "reload-orders":
          await loadMyOrders();
          break;

        case "view-product-reviews":
          showMessage(
            "Product review information is displayed in the review section.",
            "info"
          );
          break;

        default:
          console.warn("GLOBAL MARKET: Unknown action:", action);
          break;
      }

    } catch (error) {
      console.error(
        "GLOBAL MARKET action error:",
        action,
        error
      );

      showMessage(
        "This action could not be completed. Please try again.",
        "error"
      );
    }
  }

  // -----------------------------------------------------
  // FORM SUBMISSION HANDLER
  // -----------------------------------------------------

  document.addEventListener("submit", async event => {
    const form = event.target;

    if (!(form instanceof HTMLFormElement)) return;

    const formId = form.id;

    try {
      switch (formId) {
        case "gm-login-form":
          event.preventDefault();
          await signIn(form);
          break;

        case "gm-register-form":
          event.preventDefault();
          await registerAccount(form);
          break;

        case "gm-password-reset-form":
          event.preventDefault();
          await sendPasswordReset(form);
          break;

        case "gm-recovery-form":
          event.preventDefault();
          await updateRecoveredPassword(form);
          break;

        case "gm-checkout-form":
          event.preventDefault();
          await submitCheckout(form);
          break;

        case "gm-seller-registration-form":
          event.preventDefault();
          await submitSellerRegistration(form);
          break;

        case "gm-add-product-form":
          event.preventDefault();
          await addSellerProduct(form);
          break;

        case "gm-bulk-product-form":
          event.preventDefault();
          await bulkAddSellerProducts(form);
          break;

        case "gm-edit-product-form":
          event.preventDefault();
          await saveSellerProductEdit(form);
          break;

        case "gm-shipping-rate-form":
          event.preventDefault();
          await saveSellerShippingRate(form);
          break;

        default:
          if (form.classList.contains("gm-review-form")) {
            event.preventDefault();
            await submitProductReview(form);

          } else if (
            form.classList.contains("gm-seller-reply-form")
          ) {
            event.preventDefault();
            await submitSellerReviewReply(form);
          }
          break;
      }

    } catch (error) {
      console.error(
        "GLOBAL MARKET form handler error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    }
  });
 
  // -----------------------------------------------------
  // CLICK HANDLER
  // -----------------------------------------------------

  // MARKETPLACE SEARCH FILTER
  document.addEventListener("input", event => {
    if (
      event.target instanceof Element &&
      event.target.id === "gm-search"
    ) {
      renderPublicProducts();
    }
  });

  document.addEventListener("click", async event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    // HOMEPAGE CATEGORY CARD FILTER
    const categoryCard = target.closest(
      ".categories .category[data-category]"
    );

    if (categoryCard) {
      event.preventDefault();

      selectedPublicCategory = (
        categoryCard.dataset.category || "all"
      ).trim();

      document.querySelectorAll(
        ".categories .category"
      ).forEach(card => {
        card.classList.toggle(
          "active",
          card === categoryCard
        );
      });

      document.getElementById("marketplace")?.scrollIntoView({
        behavior: "smooth"
      });

      renderPublicProducts();
      return;
    }

    // HEADER SIGN IN / SIGN OUT BUTTON
    const loginButton = target.closest("#gm-open-login");

    if (loginButton) {
      event.preventDefault();

      if (currentUser) {
        await signOut();
        return;
      }

      authScreen();

      document.getElementById("sell")?.scrollIntoView({
        behavior: "smooth"
      });

      return;
    }

    // GENERAL ACTION HANDLER
    const button = target.closest("[data-action]");

    if (!button) return;

    event.preventDefault();

    try {
      await handleAction(button, event);
    } catch (error) {
      console.error(
        "GLOBAL MARKET action error:",
        error
      );

      showMessage(
        getErrorMessage(error),
        "error"
      );
    }
  });

  // -----------------------------------------------------
  // PRODUCT IMAGE PREVIEW
  // -----------------------------------------------------

  app.addEventListener("change", event => {
    const input = event.target;

    if (
      !(input instanceof HTMLInputElement) ||
      input.name !== "images"
    ) {
      return;
    }

    const preview = document.getElementById(
      "gm-product-image-preview"
    );

    if (!preview) return;

    const files = Array.from(input.files || []);

    if (files.length > 20) {
      input.value = "";

      preview.innerHTML = "";

      showMessage(
        "You can select a maximum of 20 images.",
        "error"
      );
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    for (const file of files) {
      if (
        !allowedTypes.includes(file.type) ||
        file.size > 5 * 1024 * 1024
      ) {
        input.value = "";
        preview.innerHTML = "";

        showMessage(
          "Images must be JPG, PNG or WEBP and smaller than 5 MB.",
          "error"
        );
        return;
      }
    }

    preview.innerHTML = files.map(file => {
      const url = URL.createObjectURL(file);

      return `
        <img
          src="${url}"
          alt="Image preview"
          style="
            width:75px;
            height:75px;
            object-fit:cover;
            border-radius:8px;
            margin:4px;
          ">
      `;
    }).join("");
  });

  // -----------------------------------------------------
  // AUTO-SAVE SELLER PRODUCT FORM
  // -----------------------------------------------------

  app.addEventListener("input", event => {
    if (event.target.closest("#gm-add-product-form")) {
      saveSellerProductDraft();
    }
  });

  // The Add Product panel is moved directly under <body> on mobile.
  // Listen on document so size selection still works after that portal move.
  document.addEventListener("change", event => {
    if (event.target instanceof Element && event.target.closest("#gm-add-product-form")) {
      if (event.target.id === "gm-product-size-type") {
        const type = event.target.value;
        const clothing = document.getElementById("gm-clothing-size-options");
        const shoes = document.getElementById("gm-shoe-size-options");
        if (clothing) clothing.hidden = type !== "clothing";
        if (shoes) shoes.hidden = type !== "shoes";
        document.querySelectorAll('#gm-add-product-form input[name="sizes"]').forEach(input => {
          const active = type === "clothing"
            ? FASHION_SIZES.includes(input.value)
            : type === "shoes"
              ? SHOE_SIZES.includes(input.value)
              : false;
          if (!active) input.checked = false;
        });
      }
      saveSellerProductDraft();
    }
  });

  // -----------------------------------------------------
  // SEARCH AND CATEGORY FILTERS
  // -----------------------------------------------------

  document.addEventListener("input", event => {
    if (
      event.target?.id === "gm-search"
    ) {
      renderPublicProducts();
    }
  });

  document.addEventListener("change", event => {
    if (
      event.target?.id === "gm-category-filter"
    ) {
      renderPublicProducts();
    }
  });

  // -----------------------------------------------------
  // AUTH STATE LISTENER
  // -----------------------------------------------------

  supabase.auth.onAuthStateChange(
    (event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryMode = true;

        currentUser = session?.user || null;

        recoveryScreen();
        return;
      }

      if (event === "SIGNED_OUT") {
        currentUser = null;
        currentProfile = null;
        currentSeller = null;

        recoveryMode = false;

        document.body.classList.remove(
          "gm-account-active"
        );
        setPublicSellerNavigation(false);

        authScreen();
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        if (session?.user) {
          currentUser = session.user;

          if (!recoveryMode) {
            loadDashboard().catch(error => {
              console.error(
                "GLOBAL MARKET auth dashboard error:",
                error
              );
            });
          }
        }
      }
    }
  );

  // -----------------------------------------------------
  // APPLICATION STARTUP
  // -----------------------------------------------------

  async function startGlobalMarket() {
    pageStyles();

    // Public products should load independently
    // from account/session loading.
    const publicProductsTask = withTimeout(
      loadPublicProducts(),
      20000
    ).catch(error => {
      console.error(
        "GLOBAL MARKET public products startup error:",
        error
      );

      document.querySelectorAll(
        "#gm-public-products"
      ).forEach(container => {
        container.innerHTML = `
          <p>
            Products could not be loaded.
            Please refresh the page.
          </p>
        `;
      });
    });

    // Read current authentication session.
    try {
      const { data, error } = await withTimeout(
        supabase.auth.getSession(),
        15000
      );

      if (error) throw error;

      currentUser = data?.session?.user || null;

    } catch (error) {
      console.error(
        "GLOBAL MARKET session error:",
        error
      );

      currentUser = null;
      currentProfile = null;
      currentSeller = null;
    }

    document.body.classList.toggle(
      "gm-account-active",
      Boolean(currentUser)
    );

    const searchParams = new URLSearchParams(
      window.location.search
    );

    const hashParams = new URLSearchParams(
      window.location.hash.replace(/^#/, "")
    );

  const isRecovery =
  recoveryMode ||
  searchParams.get("gm_recovery") === "1" ||
  searchParams.get("type") === "recovery" ||
  hashParams.get("type") === "recovery";
    if (isRecovery) {
  recoveryMode = true;

  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("gm_recovery");

  window.history.replaceState(
    {},
    document.title,
    cleanUrl.pathname + cleanUrl.search + cleanUrl.hash
  );

  recoveryScreen();

  await publicProductsTask;
  return;
}

    // Load account independently.
    if (currentUser) {
      try {
        await withTimeout(
          loadDashboard(),
          20000
        );
      } catch (error) {
        console.error(
          "GLOBAL MARKET dashboard startup error:",
          error
        );

        showMessage(
          "Your account could not be loaded. Please refresh.",
          "error"
        );
      }
  
    } else {
      document.getElementById("gm-seller-top-menu")?.remove();
      document.getElementById("gm-buyer-top-menu")?.remove();

      setAccountPageVisibility(false);

      app.innerHTML = "";

      renderFloatingCartButton();
    }
    // Finish loading public products.
    await publicProductsTask;

    // Open the exact shared product after its public data is ready.
    const sharedProductId = searchParams.get("product");
    if (sharedProductId) {
      const sharedProduct = publicProducts.find(
        item => String(item.id) === String(sharedProductId)
      );

      if (sharedProduct) {
        openProductDetails(sharedProduct.id);
        document.getElementById("marketplace")?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      } else {
        showMessage("This product is no longer available.", "error");
      }

      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("product");
      cleanUrl.searchParams.delete("shop");
      window.history.replaceState(
        {},
        document.title,
        cleanUrl.pathname + cleanUrl.search + cleanUrl.hash
      );
    }

    // Process Stripe return after session and account are known.
    try {
      await withTimeout(
        handleStripeReturn(),
        25000
      );
    } catch (error) {
      console.error(
        "GLOBAL MARKET Stripe return error:",
        error
      );
    }

    // Floating cart is available on all account screens.
    renderFloatingCartButton();
  }

  // -----------------------------------------------------
  // START APPLICATION
  // -----------------------------------------------------

  startGlobalMarket().catch(error => {
    console.error(
      "GLOBAL MARKET fatal startup error:",
      error
    );

    showMessage(
      "GLOBAL MARKET could not start. Please refresh the page.",
      "error"
    );
  });

})();
// -----------------------------------------------------
// BUTTON LOADING
// -----------------------------------------------------

function setButtonLoading(button, loading, text = "") {
  if (!button) return;

  if (loading) {
    button.dataset.originalText = button.textContent;
    button.disabled = true;
    button.textContent = text || "Please wait...";
  } else {
    button.disabled = false;
    button.textContent =
      button.dataset.originalText ||
      "Continue to Secure Payment";

    delete button.dataset.originalText;
  }
}


