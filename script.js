
(() => {
  "use strict";

  const supabase = window.supabaseClient;
  const app = document.getElementById("global-market-app");

  if (!supabase || !app) {
    console.error("GLOBAL MARKET: Supabase or app container missing.");
    return;
  }

  const CART_KEY = "global_market_cart";
  const PENDING_ORDER_KEY = "global_market_pending_order";
  const money = value => "€" + Number(value || 0).toFixed(2);

  let currentUser = null;
  let currentProfile = null;
  let currentSeller = null;
  let publicProducts = [];
  let reviewStats = {};
  let cart = readCart();

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showMessage(message, type = "info") {
    let box = document.getElementById("gm-message");

    if (!box) {
      box = document.createElement("div");
      box.id = "gm-message";
      app.prepend(box);
    }

    box.textContent = message;
    box.className = "gm-message gm-" + type;
    box.style.cssText =
      "padding:12px;margin:12px 0;border-radius:8px;" +
      "background:" + (
        type === "error" ? "#fee2e2" :
        type === "success" ? "#dcfce7" : "#e0f2fe"
      ) + ";color:#222;";

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function readCart() {
    try {
      const value = JSON.parse(
        localStorage.getItem(CART_KEY) || "{}"
      );

      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return {};
      }

      const cleanCart = {};

      Object.entries(value).forEach(([id, quantity]) => {
        const amount = Number(quantity);

        if (id && Number.isInteger(amount) && amount > 0) {
          cleanCart[id] = amount;
        }
      });

      return cleanCart;
    } catch {
      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (error) {
      console.error("GLOBAL MARKET cart storage error:", error);
      showMessage("Could not save your shopping cart.", "error");
    }
  }

  function getPrice(product) {
    return Number(product.price_eur ?? product.price ?? 0);
  }

  function getProductName(product) {
    return product.name_en || product.name || "Product";
  }

 function getProductImages(product) {
  const images = Array.isArray(product.image_urls)
    ? product.image_urls
    : [];

  const urls = images.length
    ? images
    : [product.image_url || ""];

  return [...new Set(
    urls.filter(url =>
      typeof url === "string" &&
      /^https?:\/\//i.test(url)
    )
  )];
}

function getProductImage(product) {
  return getProductImages(product)[0] || "";
}

  function formatDate(value) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }

    return date.toLocaleString();
  }

  function subscriptionIsActive(seller) {
  if (!seller) return false;

  const expiresAt = seller.subscription_expires_at;

  return (
    seller.is_approved === true &&
    seller.subscription_status === "active" &&
    !!expiresAt &&
    new Date(expiresAt).getTime() > Date.now()
  );
}

  function renderStars(rating) {
    const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return "★".repeat(value) + "☆".repeat(5 - value);
  }

function header(title = "INTERNATIONAL GLOBAL MARKET") {
  const loggedIn = !!currentUser;
  const isSeller = !!currentSeller;

  return `
    <header class="gm-header">

      <div class="gm-header-top">

        <div class="gm-brand-area">
          <div class="gm-brand-mark">G</div>

          <div class="gm-brand-text">
            <h1>${escapeHTML(title)}</h1>
            <p>INTERNATIONAL GLOBAL MARKET</p>
          </div>
        </div>

      </div>

      <nav class="gm-top-menu">

        ${
          loggedIn
            ? `
              ${
                !isSeller
                  ? `<button type="button"
                       data-action="seller-registration">
                       Become a Seller
                     </button>`
                  : ""
              }

              ${
                isSeller
                  ? `<button type="button"
                       data-action="go-add-product">
                       Add Product
                     </button>`
                  : ""
              }

              <button type="button"
                class="gm-button secondary"
                data-action="logout">
                Sign Out
              </button>
            `
            : `
              <button type="button" data-action="go-home">
                Home
              </button>

              <button type="button" data-action="go-categories">
                Categories
              </button>

              <button type="button" data-action="go-marketplace">
                Marketplace
              </button>

             <button type="button" data-action="seller-registration">
  Become a Seller
</button>

<button
  type="button"
  class="gm-button"
  data-action="login">
  Sign In
</button>
`
        }

      </nav>

    </header>
  `;
}

  function pageStyles() {
    if (document.getElementById("gm-dynamic-styles")) return;

    const style = document.createElement("style");
    style.id = "gm-dynamic-styles";

    style.textContent = `
      #global-market-app {
        max-width:1100px;
        margin:auto;
        padding:16px;
        color:#202a27;
        font-family:Arial,sans-serif;
      }

      #global-market-app * {
        box-sizing:border-box;
      }

      .gm-header {
        background:#147d62;
        color:white;
        padding:22px;
        border-radius:12px;
        margin-bottom:20px;
      }

      .gm-header h1 {
        margin:0 0 6px;
        font-size:26px;
      }

      .gm-header p {
        margin:0;
      }

      .gm-panel {
        background:#fff;
        border:1px solid #e1e8e4;
        border-radius:12px;
        padding:16px;
        margin:16px 0;
      }

      .gm-grid {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(210px,1fr));
        gap:14px;
      }

      .gm-card {
        border:1px solid #e1e8e4;
        border-radius:10px;
        padding:12px;
        background:white;
        min-width:0;
      }

   .gm-product-gallery-view {
  width:100%;
  margin:10px 0;
}

.gm-main-product-image {
  display:flex;
  align-items:center;
  justify-content:center;
  width:100%;
  height:280px;
  padding:8px;
  background:#f7f9f8;
  border:1px solid #e1e8e4;
  border-radius:10px;
  cursor:zoom-in;
}

.gm-main-product-image img {
  width:100%;
  height:100%;
  object-fit:contain;
  display:block;
}

.gm-product-thumbnails {
  display:flex;
  gap:8px;
  overflow-x:auto;
  padding:8px 0;
}

.gm-product-thumbnails button {
  flex:0 0 75px;
  width:75px;
  height:75px;
  padding:3px;
  border:1px solid #d1d5db;
  border-radius:8px;
  background:#fff;
  overflow:hidden;
  cursor:pointer;
}

.gm-product-thumbnails img {
  width:100%;
  height:100%;
  object-fit:contain;
  display:block;
}

.gm-product-gallery button {
  flex:0 0 125px;
  width:125px;
  height:125px;
  padding:0;
  border:0;
  background:#f2f5f3;
  border-radius:8px;
  overflow:hidden;
  cursor:pointer;
}

.gm-product-gallery img {
  width:100%;
  height:100%;
  object-fit:contain;
  border-radius:8px;
  display:block;
}

.gm-product-gallery button:focus-visible {
  outline:3px solid #147d62;
  outline-offset:2px;
}

      .gm-card h3 {
        margin:10px 0 6px;
      }

      .gm-price {
        color:#147d62;
        font-weight:bold;
        font-size:18px;
      }

      .gm-button,
      #global-market-app button {
        border:0;
        border-radius:7px;
        padding:10px 14px;
        background:#147d62;
        color:white;
        cursor:pointer;
        margin:4px 3px 4px 0;
      }

      #global-market-app button:disabled {
        opacity:.5;
        cursor:not-allowed;
      }

      .gm-button.secondary {
        background:#64748b;
      }

      .gm-button.danger {
        background:#b91c1c;
      }

      #global-market-app input,
      #global-market-app select,
      #global-market-app textarea {
        display:block;
        width:100%;
        padding:11px;
        margin:7px 0 13px;
        border:1px solid #cbd5d1;
        border-radius:7px;
        background:white;
        color:#222;
      }

      .gm-form {
        max-width:600px;
      }

      .gm-row {
        display:flex;
        gap:10px;
        flex-wrap:wrap;
        align-items:center;
        justify-content:space-between;
      }

      .gm-muted {
        color:#64748b;
        font-size:14px;
      }

      .gm-table-wrap {
        overflow-x:auto;
      }

      .gm-table {
        width:100%;
        border-collapse:collapse;
        min-width:600px;
      }

      .gm-table th,
      .gm-table td {
        padding:10px;
        border-bottom:1px solid #e2e8f0;
        text-align:left;
        vertical-align:top;
      }

      .gm-table th {
        background:#f1f5f3;
      }

      .gm-section-title {
        margin:24px 0 10px;
      }

      .gm-status {
        font-weight:bold;
        text-transform:capitalize;
      }

      .gm-cart-line {
        display:flex;
        gap:10px;
        justify-content:space-between;
        border-bottom:1px solid #e2e8f0;
        padding:10px 0;
      }

      .gm-rating {
        color:#d18b00;
        font-size:19px;
        letter-spacing:2px;
      }

      .gm-review {
        border:1px solid #e2e8f0;
        border-radius:8px;
        padding:12px;
        margin:10px 0;
        background:#fbfdfc;
      }

      .gm-review-pending {
        border-left:4px solid #d97706;
      }

      .gm-review-approved {
        border-left:4px solid #15803d;
      }

      .gm-review-rejected {
        border-left:4px solid #b91c1c;
      }

      .gm-review-form {
        margin-top:12px;
        padding:12px;
        background:#f8faf9;
        border-radius:8px;
      }

      .gm-review-text {
        white-space:pre-wrap;
        overflow-wrap:anywhere;
      }

      @media(max-width:600px) {
        #global-market-app {
          padding:10px;
        }

        .gm-header h1 {
          font-size:22px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // AUTHENTICATION SCREENS

function authScreen(view = "login") {
  let authContent = "";

  if (view === "login") {
    authContent = `
      <div class="gm-auth-card">
        <h2>Sign In</h2>
        <p>Access your marketplace account.</p>

        <form id="gm-login-form" data-form="login">
          <label>Email</label>
          <input type="email" name="email" required autocomplete="email">

          <label>Password</label>
          <input type="password" name="password" required
                 autocomplete="current-password">

          <button type="submit">Sign In</button>
        </form>

        <p>
          <button type="button" data-auth-view="reset">
            Forgot password?
          </button>
        </p>

        <p>
          Don't have an account?
          <button type="button" data-auth-view="register">
            Create Account
          </button>
        </p>
      </div>
    `;
  } else if (view === "register") {
    authContent = `
      <div class="gm-auth-card">
        <h2>Create an Account</h2>
        <p>Join our international marketplace.</p>

        <form id="gm-register-form" data-form="register">
          <label>Full name</label>
          <input name="full_name" required autocomplete="name">

          <label>Email</label>
          <input type="email" name="email" required autocomplete="email">

          <label>Password (minimum 8 characters)</label>
          <input type="password" name="password" minlength="8"
                 required autocomplete="new-password">

          <button type="submit">Create Account</button>
        </form>

        <p>
          Already have an account?
          <button type="button" data-auth-view="login">
            Sign In
          </button>
        </p>
      </div>
    `;
  } else if (view === "reset") {
    authContent = `
      <div class="gm-auth-card gm-reset-card">
        <h2>Forgot Password?</h2>
        <p>Enter your email to receive a password reset link.</p>

        <form id="gm-reset-form" data-form="password-reset">
          <input type="email" name="email"
                 placeholder="Your email" required autocomplete="email">

          <button type="submit">Send Password Reset Link</button>
        </form>

        <p>
          <button type="button" data-auth-view="login">
            Back to Sign In
          </button>
        </p>
      </div>
    `;
  }

  app.innerHTML = `
    ${header()}

    <section class="gm-panel gm-form gm-auth-page">
      <div class="gm-auth-heading">
        <p class="gm-auth-eyebrow">INTERNATIONAL GLOBAL MARKET</p>
        <h2>Welcome to Global Market</h2>
        <p>Sign in or create your account to explore global opportunities.</p>
      </div>

      ${authContent}
    </section>
  `;
}

  function recoveryScreen() {
    app.innerHTML = `
      ${header()}

      <section class="gm-panel gm-form">
        <h2>Set a new password</h2>

        <form id="gm-recovery-form" data-form="recovery">
          <label>New password</label>
          <input type="password" name="password" minlength="8" required>

          <label>Confirm new password</label>
          <input type="password" name="confirm_password"
                 minlength="8" required>

          <button type="submit">Update Password</button>
        </form>
      </section>
    `;
  }

  // BUYER DASHBOARD

  function buyerScreen() {
    app.innerHTML = `
      ${header("GLOBAL MARKET")}

      <section class="gm-panel">
        <div class="gm-row">
          <div>
            <h2>Welcome to GLOBAL MARKET</h2>
            <p class="gm-muted">
              Discover products from independent sellers around the world.
            </p>
          </div>

          <div>
            <button data-action="seller-registration">Become a Seller</button>
            <button class="gm-button secondary" data-action="logout">
              Sign Out
            </button>
          </div>
        </div>
      </section>

      <section class="gm-panel">
        <h2>Explore Marketplace</h2>

<label for="gm-search">Search products</label>

<div class="gm-row" style="gap:10px;">
  <input
    id="gm-search"
    type="search"
    placeholder="Search by product name or description..."
    style="flex:1;min-width:0;"
  >

 <button
  type="button"
  id="gm-search-button"
  class="gm-button"
>
  Search
</button>
</div>

        <label for="gm-category-filter">Filter by category</label>
        <select id="gm-category-filter">
          <option value="">All Categories</option>
        </select>


<div id="gm-cart-panel" style="
  display:none;
  position:fixed;
  right:18px;
  bottom:96px;
  z-index:9989;
  width: min(360px, calc(100vw - 36px));
  max-height:70vh;
  overflow-y:auto;
  background:white;
  color:#222;
  padding:18px;
  border-radius:14px;
  box-shadow:0 6px 25px rgba(0,0,0,.25);
">
  <div style="
    display:flex;
    justify-content:space-between;
    align-items:center;
    margin-bottom:15px;
  ">
    <h2 style="margin:0;">Shopping Cart</h2>
    <button type="button" data-action="close-cart"
      style="font-size:22px;border:0;background:none;cursor:pointer;">
      ×
    </button>
  </div>

  <div id="gm-cart-items"></div>

  <div class="gm-row">
    <strong id="gm-cart-total">Total: €0.00</strong>
    <button data-action="checkout">Place Order</button>
  </div>
</div>

        <div id="gm-public-products" class="gm-grid">
          Loading products...
        </div>
      </section>

      <section class="gm-panel">
        <h2>My Orders</h2>
        <div id="gm-my-orders">Loading orders...</div>
      </section>
    `;

    attachBuyerSearch();
renderCart();
renderFloatingCartButton();
loadMyOrders();
loadPublicProducts();
}

  // PUBLIC MARKETPLACE SEARCH

function attachBuyerSearch() {
  const search = document.getElementById("gm-search");
  const category = document.getElementById("gm-category-filter");
  const searchButton = document.getElementById("gm-search-button");

  if (searchButton) {
    searchButton.onclick = function(event) {
      event.preventDefault();
      renderPublicProducts();
    };
  }

  if (search) {
    search.oninput = renderPublicProducts;

    search.onkeydown = function(event) {
      if (event.key === "Enter") {
        event.preventDefault();
        renderPublicProducts();
      }
    };
  }

  if (category) {
    category.onchange = renderPublicProducts;
  }
}


  async function loadPublicProducts() {
    const container = document.getElementById("gm-public-products");
    if (!container) return;

    container.textContent = "Loading products...";

    try {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .eq("approval_status", "approved")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("GLOBAL MARKET public products error:", error);
        container.textContent = "Could not load products: " + error.message;
        return;
      }

      publicProducts = data || [];
      reviewStats = {};

      const productIds = publicProducts.map(product => product.id);

      if (productIds.length) {
        const { data: stats, error: statsError } = await supabase
          .from("gm_product_review_stats")
          .select("product_id,average_rating,review_count")
          .in("product_id", productIds);

        if (statsError) {
          console.error("Product review stats error:", statsError);
        } else {
          (stats || []).forEach(item => {
            reviewStats[String(item.product_id)] = item;
          });
        }
      }

      const categorySelect =
        document.getElementById("gm-category-filter");

      if (categorySelect) {
        const previous = categorySelect.value;

        const categories = [...new Set(
          publicProducts.map(product => product.category).filter(Boolean)
        )].sort();

        categorySelect.innerHTML =
          '<option value="">All Categories</option>' +
          categories.map(category => `
            <option value="${escapeHTML(category)}">
              ${escapeHTML(category)}
            </option>
          `).join("");

        categorySelect.value = previous;
      }

      renderPublicProducts();
      renderCart();

    } catch (error) {
      console.error("GLOBAL MARKET public products error:", error);
      container.textContent =
        "Could not load products. Please refresh the page.";
    }
  }
  
const selectedProductSizes = {};

function selectProductSize(button) {
  const productId = String(button.dataset.id);
  const size = button.dataset.size;

  selectedProductSizes[productId] = size;

  document
    .querySelectorAll(
      `[data-action="select-product-size"][data-id="${productId}"]`
    )
    .forEach(item => {
      const active = item.dataset.size === size;

      item.classList.toggle("selected", active);
      item.setAttribute("aria-pressed", String(active));
    });

  const message = document.getElementById(
    "gm-selected-size-" + productId
  );

  if (message) {
    message.textContent = "Selected size: " + size;
  }
}

function renderPublicProducts() {
  const container = document.getElementById("gm-public-products");
  if (!container) return;

  const search = (
    document.getElementById("gm-search")?.value || ""
  ).trim().toLowerCase();

  const category =
    document.getElementById("gm-category-filter")?.value || "";

  const filtered = publicProducts.filter(product => {
    const name = getProductName(product).toLowerCase();

    const description = String(
      product.description_en || product.description || ""
    ).toLowerCase();

    return (
      (!search || name.includes(search) || description.includes(search)) &&
      (!category || product.category === category)
    );
  });

  if (!filtered.length) {
    container.innerHTML = "<p>No products found.</p>";
    return;
  }

  container.innerHTML = filtered.map(product => {
    const images = getProductImages(product);
    const stock = Number(product.stock || 0);
    const stats = reviewStats[String(product.id)];
    const average = stats ? Number(stats.average_rating || 0) : 0;
    const count = stats ? Number(stats.review_count || 0) : 0;

    const isFashion =
      String(product.category || "").toLowerCase() === "fashion";

    return `
      <article class="gm-card">

        ${
          images.length
            ? `
              <div class="gm-product-gallery-view">
                <button
                  type="button"
                  class="gm-main-product-image"
                  data-action="view-product-image"
                  data-url="${escapeHTML(images[0])}"
                >
                  <img
                    src="${escapeHTML(images[0])}"
                    alt="${escapeHTML(getProductName(product))}"
                    loading="lazy"
                  >
                </button>

                ${
                  images.length > 1
                    ? `
                      <div class="gm-product-thumbnails">
                        ${images.map((image, index) => `
                          <button
                            type="button"
                            data-action="select-product-image"
                            data-url="${escapeHTML(image)}"
                          >
                            <img
                              src="${escapeHTML(image)}"
                              alt="Product image ${index + 1}"
                              loading="lazy"
                            >
                          </button>
                        `).join("")}
                      </div>
                    `
                    : ""
                }
              </div>
            `
            : `<div>No image</div>`
        }

        <p class="gm-price">${money(getPrice(product))}</p>

        <h3>${escapeHTML(getProductName(product))}</h3>

        <p>${escapeHTML(
          product.description_en || product.description || ""
        )}</p>

        <p class="gm-muted">
          Category: ${escapeHTML(product.category || "General")}
        </p>

        <p class="gm-muted">Stock: ${stock}</p>

        ${
          isFashion
            ? `
              <div class="gm-size-selector">
                <p><strong>Select Size:</strong></p>

                <div class="gm-size-options">
                  ${["XS", "S", "M", "L", "XL"].map(size => `
                    <button
                      type="button"
                      class="gm-size-button"
                      data-action="select-product-size"
                      data-id="${escapeHTML(product.id)}"
                      data-size="${size}"
                      aria-pressed="false"
                    >
                      ${size}
                    </button>
                  `).join("")}
                </div>

                <p
                  class="gm-muted"
                  id="gm-selected-size-${escapeHTML(product.id)}"
                >
                  Please select a size.
                </p>
              </div>
            `
            : ""
        }

        <p>
          <span class="gm-rating">${renderStars(average)}</span>
          <br>
          <span class="gm-muted">
            ${
              count
                ? average.toFixed(1) + " / 5 · " + count + " reviews"
                : "No reviews yet"
            }
          </span>
        </p>

        <button
          data-action="toggle-product-reviews"
          data-id="${escapeHTML(product.id)}"
        >
          View Reviews
        </button>

        <div id="gm-reviews-${escapeHTML(product.id)}" hidden></div>

        <button
          data-action="add-cart"
          data-id="${escapeHTML(product.id)}"
          ${stock <= 0 ? "disabled" : ""}
        >
          Add to Cart
        </button>

      </article>
    `;
  }).join("");
}

  // SHOPPING CART

 
function addToCart(productId) {
  const product = publicProducts.find(
    item => String(item.id) === String(productId)
  );

  if (!product) {
    showMessage("Product not found.", "error");
    return;
  }

  const isFashion =
    String(product.category || "").toLowerCase() === "fashion";

  const size = isFashion
    ? selectedProductSizes[String(productId)]
    : null;

  if (isFashion && !size) {
    showMessage("Please select a size first.", "error");
    return;
  }

  const stock = Number(product.stock || 0);
  const cartKey = isFashion
    ? `${productId}_${size}`
    : String(productId);

  const currentQuantity = Number(cart[cartKey] || 0);

  const totalProductQuantity = Object.entries(cart)
    .filter(([key]) =>
      key === String(productId) ||
      key.startsWith(String(productId) + "_")
    )
    .reduce((sum, [, quantity]) => sum + Number(quantity || 0), 0);

  if (totalProductQuantity >= stock) {
    showMessage("Not enough stock available.", "error");
    return;
  }

  cart[cartKey] = currentQuantity + 1;

  saveCart();
  renderCart();
  renderFloatingCartButton();

  showMessage("Product added to cart.", "success");
}


function removeFromCart(cartKey) {
  delete cart[cartKey];

  saveCart();
  renderCart();
  renderFloatingCartButton();

  showMessage("Product removed from cart.", "success");
}

function changeCartQuantity(cartKey, change) {
  const item = getCartItems().find(
    item => item.cart_key === String(cartKey)
  );

  if (!item) {
    showMessage("Product not found in cart.", "error");
    return;
  }

  const newQuantity = item.quantity + Number(change);

  const totalProductQuantity = getCartItems()
    .filter(cartItem =>
      String(cartItem.product_id) === String(item.product_id)
    )
    .reduce((sum, cartItem) => sum + cartItem.quantity, 0);

  const stock = Number(item.product.stock || 0);

  if (newQuantity <= 0) {
    delete cart[cartKey];
  } else if (
    totalProductQuantity - item.quantity + newQuantity > stock
  ) {
    showMessage("Not enough stock available.", "error");
    return;
  } else {
    cart[cartKey] = newQuantity;
  }

  saveCart();
  renderCart();
  renderFloatingCartButton();
}

function getCartItems() {
  return Object.entries(cart)
    .map(([cartKey, quantity]) => {
      const separator = cartKey.lastIndexOf("_");
      const possibleSize = cartKey.substring(separator + 1);

      const hasSize = ["XS", "S", "M", "L", "XL"]
        .includes(possibleSize);

      const productId = hasSize
        ? cartKey.substring(0, separator)
        : cartKey;

      const size = hasSize ? possibleSize : null;

      const product = publicProducts.find(
        item => String(item.id) === String(productId)
      );

      if (!product) return null;

      return {
        cart_key: cartKey,
        product,
        product_id: product.id,
        size,
        quantity: Number(quantity),
        price_eur: getPrice(product)
      };
    })
    .filter(item => item && item.quantity > 0);
}
function calculateCartTotal() {
  return getCartItems().reduce(
    (total, item) => total + item.price_eur * item.quantity,
    0
  );
}

// FLOATING SHOPPING CART STATE
let gmCartOpen = false;
  
function renderCart() {
  const container = document.getElementById("gm-cart-items");
  const totalElement = document.getElementById("gm-cart-total");

  if (!container || !totalElement) return;

  const items = getCartItems();

  if (!items.length) {
    container.innerHTML = "<p>Your shopping cart is empty.</p>";
    totalElement.textContent = "Total: €0.00";
    return;
  }

  container.innerHTML = items.map(item => `
    <div class="gm-cart-line">
      <div>
        <strong>${escapeHTML(getProductName(item.product))}</strong>

        ${
          item.size
            ? `<p><strong>Size: ${item.size}</strong></p>`
            : ""
        }

        <p class="gm-muted">${money(item.price_eur)} each</p>
        <p>Quantity: ${item.quantity}</p>
      </div>

      <div>
        <button
          data-action="cart-minus"
          data-id="${escapeHTML(item.cart_key)}"
        >−</button>

        <button
          data-action="cart-plus"
          data-id="${escapeHTML(item.cart_key)}"
        >+</button>

        <button
          class="gm-button danger"
          data-action="remove-cart"
          data-id="${escapeHTML(item.cart_key)}"
        >Remove</button>
      </div>
    </div>
  `).join("");

  totalElement.textContent = "Total: " + money(calculateCartTotal());
}

function renderFloatingCartButton() {
  let button = document.getElementById("gm-floating-cart");
  const panel = document.getElementById("gm-cart-panel");

  if (!button) {
    button = document.createElement("button");
    button.id = "gm-floating-cart";
    button.type = "button";
    button.setAttribute("aria-label", "Shopping cart");

    button.innerHTML = `
      🛒
      <span id="gm-floating-cart-count" style="
        position:absolute;
        top:-4px;
        right:-4px;
        background:#e53935;
        color:white;
        border-radius:50%;
        min-width:21px;
        height:21px;
        padding:0 3px;
        font-size:12px;
        font-weight:bold;
        display:grid;
        place-items:center;
      ">0</span>
    `;

    button.style.cssText = `
      position:fixed;
      right:18px;
      bottom:22px;
      z-index:999999;
      width:62px;
      height:62px;
      border:0;
      border-radius:50%;
      background:#147d62;
      color:white;
      font-size:27px;
      cursor:grab;
      touch-action:none;
      user-select:none;
      box-shadow:0 4px 14px rgba(0,0,0,.25);
    `;

    document.body.appendChild(button);

    // DRAGGABLE CART BUTTON
    let startX = 0;
    let startY = 0;
    let offsetX = 0;
    let offsetY = 0;
    let moved = false;
    let activePointer = null;

    button.addEventListener("pointerdown", event => {
      activePointer = event.pointerId;
      moved = false;

      const rect = button.getBoundingClientRect();

      startX = event.clientX;
      startY = event.clientY;
      offsetX = event.clientX - rect.left;
      offsetY = event.clientY - rect.top;

      button.setPointerCapture(event.pointerId);
      button.style.cursor = "grabbing";
      event.preventDefault();
    });

    button.addEventListener("pointermove", event => {
      if (activePointer !== event.pointerId) return;

      const dx = event.clientX - startX;
      const dy = event.clientY - startY;

      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        moved = true;
      }

      if (!moved) return;

      const left = Math.max(
        0,
        Math.min(window.innerWidth - button.offsetWidth,
          event.clientX - offsetX)
      );

      const top = Math.max(
        0,
        Math.min(window.innerHeight - button.offsetHeight,
          event.clientY - offsetY)
      );

      button.style.left = left + "px";
      button.style.top = top + "px";
      button.style.right = "auto";
      button.style.bottom = "auto";
    });

    button.addEventListener("pointerup", event => {
      if (activePointer !== event.pointerId) return;

      activePointer = null;
      button.style.cursor = "grab";

      if (!moved) {
        const cartPanel = document.getElementById("gm-cart-panel");

        if (!cartPanel) {
          console.error("GLOBAL MARKET: Cart panel not found.");
          return;
        }

        gmCartOpen =
          getComputedStyle(cartPanel).display === "none";

        cartPanel.style.display =
          gmCartOpen ? "block" : "none";

        button.setAttribute(
          "aria-expanded",
          String(gmCartOpen)
        );

        if (gmCartOpen) {
          renderCart();
        }
      }
    });

    button.addEventListener("pointercancel", () => {
      activePointer = null;
      button.style.cursor = "grab";
    });
  }

  // CART PANEL STYLE
  if (panel) {
    panel.style.position = "fixed";
    panel.style.right = "18px";
    panel.style.bottom = "96px";
    panel.style.zIndex = "999998";
    panel.style.width = "min(360px, calc(100vw - 36px))";
    panel.style.maxHeight = "70vh";
    panel.style.overflowY = "auto";
    panel.style.background = "white";
    panel.style.color = "#222";
    panel.style.padding = "18px";
    panel.style.borderRadius = "14px";
    panel.style.boxShadow = "0 6px 25px rgba(0,0,0,.25)";
    panel.style.display = gmCartOpen ? "block" : "none";
  }

  // UPDATE CART COUNT
  const count = getCartItems().reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  );

  const countElement = button.querySelector(
    "#gm-floating-cart-count"
  );

  if (countElement) {
    countElement.textContent = count;
  }
}


  // CHECKOUT

  function checkout() {
    if (!currentUser) {
      showMessage("Please sign in before placing an order.", "error");
      return;
    }

    const items = getCartItems();

    if (!items.length) {
      showMessage("Your shopping cart is empty.", "error");
      return;
    }

    const panel = document.getElementById("gm-cart-panel");
    if (!panel) return;

    const existingForm = document.getElementById("gm-checkout-form");

    if (existingForm) {
      existingForm.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    panel.insertAdjacentHTML("beforeend", `
      <div class="gm-panel" id="gm-checkout-section">
        <h3>Delivery Information</h3>

        <form id="gm-checkout-form" data-form="checkout">
          <label>Recipient Name</label>
          <input name="recipient_name" required
                 value="${escapeHTML(currentProfile?.full_name || "")}">

          <label>Phone Number</label>
          <input name="phone" type="tel" required>

          <label>Address Line 1</label>
          <input name="address_line1" required>

          <label>Address Line 2 (Optional)</label>
          <input name="address_line2">

          <label>City</label>
          <input name="city" required>

          <label>Postal Code</label>
          <input name="postal_code" required>

          <label>Country</label>
          <input name="country" required value="Hungary">

          <label>Delivery Notes (Optional)</label>
          <textarea name="delivery_notes" rows="3"></textarea>

          <p><strong>Order Total: ${money(calculateCartTotal())}</strong></p>

          <button type="submit">Confirm and Place Order</button>

          <button type="button" class="gm-button secondary"
                  data-action="cancel-checkout">Cancel</button>
        </form>
      </div>
    `);

    document.getElementById("gm-checkout-section")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitCheckout(form) {
    if (!currentUser) {
      showMessage("Please sign in before placing an order.", "error");
      return;
    }

    const items = getCartItems();

    if (!items.length) {
      showMessage("Your shopping cart is empty.", "error");
      return;
    }

    const formData = new FormData(form);

    const delivery = {
      recipient_name: String(formData.get("recipient_name") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      address_line1: String(formData.get("address_line1") || "").trim(),
      address_line2: String(formData.get("address_line2") || "").trim(),
      city: String(formData.get("city") || "").trim(),
      postal_code: String(formData.get("postal_code") || "").trim(),
      country: String(formData.get("country") || "").trim(),
      delivery_notes: String(formData.get("delivery_notes") || "").trim()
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
      showMessage("Please complete all required delivery fields.", "error");
      return;
    }

    const orderItems = items.map(item => ({
      product_id: item.product_id,
      quantity: item.quantity
    }));

    const submitButton = form.querySelector('button[type="submit"]');

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Processing...";
    }

    try {
      let orderId = null;

      const savedOrder = localStorage.getItem(PENDING_ORDER_KEY);

      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder);

          if (
            parsed.user_id === currentUser.id &&
            parsed.order_id
          ) {
            const { data: existingOrder, error: orderCheckError } =
              await supabase
                .from("orders")
                .select("id,status,expires_at,paid_at")
                .eq("id", parsed.order_id)
                .eq("user_id", currentUser.id)
                .maybeSingle();

            if (orderCheckError) throw orderCheckError;

            const expiryTime = existingOrder?.expires_at
              ? new Date(existingOrder.expires_at).getTime()
              : null;

            const hasEnoughTime =
              expiryTime === null ||
              (
                Number.isFinite(expiryTime) &&
                expiryTime > Date.now() + 30 * 60 * 1000
              );

            if (
              existingOrder &&
              existingOrder.status === "pending" &&
              existingOrder.paid_at === null &&
              hasEnoughTime
            ) {
              orderId = existingOrder.id;
            } else {
              localStorage.removeItem(PENDING_ORDER_KEY);
            }
          } else {
            localStorage.removeItem(PENDING_ORDER_KEY);
          }
        } catch (error) {
          localStorage.removeItem(PENDING_ORDER_KEY);

          if (error?.code && error.code !== "PGRST116") {
            throw error;
          }
        }
      }

      if (!orderId) {
        const { data, error } = await supabase.rpc("gm_create_order", {
          p_items: orderItems,
          p_delivery: delivery
        });

        if (error) throw error;

        orderId = data;

        if (!orderId) {
          throw new Error("Order ID was not returned.");
        }

        localStorage.setItem(
          PENDING_ORDER_KEY,
          JSON.stringify({
            order_id: orderId,
            user_id: currentUser.id
          })
        );
      }

      const { data: checkoutData, error: checkoutError } =
        await supabase.functions.invoke("create-checkout-session", {
          body: { order_id: orderId }
        });

      if (checkoutError) throw checkoutError;

      if (!checkoutData?.url) {
        throw new Error("Stripe Checkout URL was not returned.");
      }

      window.location.assign(checkoutData.url);

    } catch (error) {
      console.error("GLOBAL MARKET Stripe checkout error:", error);

      showMessage(
        "Payment could not be started: " +
          (error.message || "Unknown error"),
        "error"
      );

    } finally {
      if (submitButton && submitButton.isConnected) {
        submitButton.disabled = false;
        submitButton.textContent = "Confirm and Place Order";
      }
    }
  }

  function cancelCheckout() {
    document.getElementById("gm-checkout-section")?.remove();
  }

  // BUYER ORDER HISTORY AND PRODUCT REVIEWS

  async function loadMyOrders() {
    const container = document.getElementById("gm-my-orders");
    if (!container || !currentUser) return;

    container.textContent = "Loading orders...";

    const { data: orders, error } = await supabase
      .from("orders")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load orders: " + error.message;
      return;
    }

    if (!orders || !orders.length) {
      container.innerHTML = "<p>You have not placed any orders yet.</p>";
      return;
    }

    const orderIds = orders.map(order => order.id);

    const { data: orderItems, error: itemsError } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds);

    if (itemsError) {
      container.textContent =
        "Could not load order items: " + itemsError.message;
      return;
    }

    const allItems = orderItems || [];
    const productIds = [...new Set(
      allItems.map(item => item.product_id).filter(Boolean)
    )];

    let productNames = {};

    if (productIds.length) {
      const { data: products, error: productsError } = await supabase
        .from("products")
        .select("id,name,name_en")
        .in("id", productIds);

      if (!productsError && products) {
        products.forEach(product => {
          productNames[String(product.id)] =
            product.name_en || product.name || "Product";
        });
      }
    }

    const { data: myReviews, error: reviewsError } = await supabase
      .from("product_reviews")
      .select("id,product_id,order_id,rating,comment,moderation_status,is_visible")
      .eq("user_id", currentUser.id);

    if (reviewsError) {
      console.error("Buyer reviews lookup error:", reviewsError);
    }

    const reviewByProduct = {};

    (myReviews || []).forEach(review => {
      reviewByProduct[String(review.product_id)] = review;
    });

    container.innerHTML = orders.map(order => {
      const items = allItems.filter(
        item => String(item.order_id) === String(order.id)
      );

      const eligibleForReview =
        order.paid_at !== null &&
        String(order.status || "").toLowerCase().trim() === "delivered";

      const itemRows = items.map(item => {
        const productId = String(item.product_id);
        const productName = productNames[productId] || "Product";
        const existingReview = reviewByProduct[productId];

        let reviewSection = "";

        if (eligibleForReview && existingReview) {
          const reviewStatus =
            existingReview.moderation_status || "pending";

          reviewSection = `
            <div class="gm-review gm-review-${escapeHTML(reviewStatus)}">
              <strong>Your review</strong>
              <div class="gm-rating">${renderStars(existingReview.rating)}</div>
              <p class="gm-review-text">${escapeHTML(existingReview.comment)}</p>
              <p class="gm-muted">
                Review status: ${escapeHTML(reviewStatus)}
              </p>
            </div>
          `;
        } else if (eligibleForReview) {
          reviewSection = `
            <div class="gm-review-form">
              <strong>Review this product</strong>

              <form data-form="product-review">
                <input type="hidden" name="product_id"
                       value="${escapeHTML(productId)}">
                <input type="hidden" name="order_id"
                       value="${escapeHTML(order.id)}">

                <label>Rating</label>
                <select name="rating" required>
                  <option value="">Choose rating</option>
                  <option value="5">5 - Excellent</option>
                  <option value="4">4 - Very good</option>
                  <option value="3">3 - Good</option>
                  <option value="2">2 - Fair</option>
                  <option value="1">1 - Poor</option>
                </select>

                <label>Your review</label>
                <textarea name="comment" rows="3"
                          minlength="1" maxlength="2000"
                          required></textarea>

                <button type="submit">Submit Review</button>
              </form>
            </div>
          `;
        }

        return `
          <li>
            <strong>${escapeHTML(productName)}</strong>
            × ${Number(item.quantity || 0)}
            — ${money(item.price_eur)}
            ${reviewSection}
          </li>
        `;
      }).join("");

      return `
        <article class="gm-card">
          <div class="gm-row">
            <strong>Order #${escapeHTML(String(order.id).slice(0, 8))}</strong>
            <span class="gm-status">${escapeHTML(order.status || "pending")}</span>
          </div>

          <p class="gm-muted">
            Date: ${escapeHTML(formatDate(order.created_at))}
          </p>

          <p><strong>Total: ${money(order.total)}</strong></p>

          <h4>Items</h4>
          <ul>${itemRows || "<li>Order items unavailable</li>"}</ul>

          <h4>Delivery Address</h4>
          <p>
            ${escapeHTML(order.recipient_name || "")}<br>
            ${escapeHTML(order.address_line1 || "")}<br>
            ${escapeHTML(order.address_line2 || "")}<br>
            ${escapeHTML(order.city || "")}
            ${escapeHTML(order.postal_code || "")}<br>
            ${escapeHTML(order.country || "")}
          </p>

          ${order.phone ? `<p>Phone: ${escapeHTML(order.phone)}</p>` : ""}
          ${
            order.delivery_notes
              ? `<p>Delivery Notes: ${escapeHTML(order.delivery_notes)}</p>`
              : ""
          }
        </article>
      `;
    }).join("");
  }

  async function submitProductReview(form) {
    if (!currentUser) {
      showMessage("Please sign in to submit a review.", "error");
      return;
    }

    const formData = new FormData(form);
    const productId = String(formData.get("product_id") || "");
    const orderId = String(formData.get("order_id") || "");
    const rating = Number(formData.get("rating"));
    const comment = String(formData.get("comment") || "").trim();

    if (!productId || !orderId) {
      showMessage("Product or order information is missing.", "error");
      return;
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      showMessage("Please select a rating from 1 to 5.", "error");
      return;
    }

    if (!comment || comment.length > 2000) {
      showMessage("Review must contain 1 to 2000 characters.", "error");
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    if (button) {
      button.disabled = true;
      button.textContent = "Submitting...";
    }

    const { error } = await supabase.rpc("gm_create_product_review", {
      p_product_id: productId,
      p_order_id: orderId,
      p_rating: rating,
      p_comment: comment
    });

    if (error) {
      console.error("Product review submission error:", error);
      showMessage("Review could not be submitted: " + error.message, "error");

      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = "Submit Review";
      }
      return;
    }

    showMessage(
      "Your review has been submitted and is waiting for admin approval.",
      "success"
    );

    await loadMyOrders();
    await loadPublicProducts();
  }

  // SELLER REGISTRATION

  function sellerRegistrationScreen() {
    app.innerHTML = `
      ${header("Become a Seller")}

      <section class="gm-panel gm-form">
        <h2>Create Your Seller Account</h2>

        <form id="gm-seller-registration-form"
              data-form="seller-registration">

          <label>Store Name</label>
          <input name="store_name" required>

          <label>Country</label>
          <input name="country" required>

          <label>Store Description</label>
          <textarea name="description" rows="4" required></textarea>

          <button type="submit">Submit Seller Application</button>

          <button type="button"
                  class="gm-button secondary"
                  data-action="back-dashboard">
            Back
          </button>
        </form>
      </section>
    `;
  }

  async function submitSellerRegistration(form) {
    if (!currentUser) {
      showMessage("Please sign in first.", "error");
      return;
    }

    const formData = new FormData(form);

    const storeName = String(formData.get("store_name") || "").trim();
    const country = String(formData.get("country") || "").trim();
    const description = String(formData.get("description") || "").trim();

    if (!storeName || !country || !description) {
      showMessage("Please complete all fields.", "error");
      return;
    }

    const { data: existingSeller, error: checkError } = await supabase
      .from("sellers")
      .select("id")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (checkError) {
      showMessage(checkError.message, "error");
      return;
    }

    if (existingSeller) {
      showMessage("A seller account already exists.", "error");
      await loadSellerDashboard();
      return;
    }

    const { error } = await supabase
      .from("sellers")
      .insert({
        user_id: currentUser.id,
        store_name: storeName,
        country,
        description
      });

    if (error) {
      showMessage("Registration failed: " + error.message, "error");
      return;
    }

    showMessage("Seller application submitted successfully.", "success");
    await loadSellerDashboard();
  }

// FLOATING DASHBOARD PANEL MANAGER

let gmActiveFloatingPanel = null;

function setupFloatingPanels(panelSpecs, dashboardTitle) {
  document.getElementById("gm-floating-layer")?.remove();
  document.getElementById("gm-floating-dock")?.remove();

  gmActiveFloatingPanel = null;

  const headerElement = app.querySelector(".gm-header");
  if (!headerElement) return;

  const dock = document.createElement("nav");
  dock.id = "gm-floating-dock";
  dock.className = "gm-floating-dock";
  dock.setAttribute("aria-label", dashboardTitle);

  const layer = document.createElement("div");
  layer.id = "gm-floating-layer";
  layer.className = "gm-floating-layer";

  const windowBox = document.createElement("div");
  windowBox.className = "gm-floating-window";

  const windowHeader = document.createElement("div");
  windowHeader.className = "gm-floating-window-header";

  const title = document.createElement("h2");
  title.textContent = dashboardTitle;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "gm-floating-close";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Close panel");

  const content = document.createElement("div");
  content.className = "gm-floating-content";

  windowHeader.append(title, closeButton);
  windowBox.append(windowHeader, content);
  layer.appendChild(windowBox);

  function closeFloatingPanel() {
    layer.classList.remove("is-open");
    dock.querySelectorAll("button").forEach(button => {
      button.classList.remove("is-active");
      button.setAttribute("aria-expanded", "false");
    });

    if (gmActiveFloatingPanel) {
      gmActiveFloatingPanel.hidden = true;
    }

    gmActiveFloatingPanel = null;
  }

  function openFloatingPanel(panel, button, panelTitle) {
    if (gmActiveFloatingPanel === panel) {
      closeFloatingPanel();
      return;
    }

    if (gmActiveFloatingPanel) {
      gmActiveFloatingPanel.hidden = true;
    }

    dock.querySelectorAll("button").forEach(item => {
      item.classList.remove("is-active");
      item.setAttribute("aria-expanded", "false");
    });

    gmActiveFloatingPanel = panel;
    panel.hidden = false;

    title.textContent = panelTitle;
    layer.classList.add("is-open");

    button.classList.add("is-active");
    button.setAttribute("aria-expanded", "true");
  }

  panelSpecs.forEach(spec => {
    const panel = spec.element;

    if (!panel) return;

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = spec.label;
    button.setAttribute("aria-expanded", "false");

    button.addEventListener("click", () => {
      openFloatingPanel(panel, button, spec.label);
    });

    dock.appendChild(button);

    panel.hidden = true;
    content.appendChild(panel);
  });

  closeButton.addEventListener("click", closeFloatingPanel);

  layer.addEventListener("click", event => {
    if (event.target === layer) {
      closeFloatingPanel();
    }
  });

  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && layer.classList.contains("is-open")) {
      closeFloatingPanel();
    }
  });

  headerElement.insertAdjacentElement("afterend", dock);
  app.appendChild(layer);
}

  // SELLER DASHBOARD

  async function loadSellerDashboard() {
    if (!currentUser) {
      showMessage("Please sign in first.", "error");
      authScreen();
      return;
    }

    const { data: seller, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    if (!seller) {
      currentSeller = null;
      sellerRegistrationScreen();
      return;
    }

    currentSeller = seller;
    sellerScreen();
  }

function sellerScreen() {
  const active = subscriptionIsActive(currentSeller);

  app.innerHTML = `
    ${header("Seller Dashboard")}

    <main class="gm-dashboard">

      <!-- SELLER PROFILE -->
      <section class="gm-panel gm-dashboard-card gm-seller-summary">

        <div class="gm-dashboard-heading">
          <div>
            <span class="gm-section-eyebrow">SELLER ACCOUNT</span>
            <h2>${escapeHTML(currentSeller.store_name)}</h2>
            <p>${escapeHTML(currentSeller.country || "")}</p>
          </div>

          <span class="gm-status-badge ${active ? "active" : "inactive"}">
            ${active ? "Active Account" : "Inactive Account"}
          </span>
        </div>

        <div class="gm-seller-info-grid">

          <div class="gm-info-item">
            <span>Approval</span>
            <strong>${currentSeller.is_approved ? "Approved" : "Pending"}</strong>
          </div>

          <div class="gm-info-item">
            <span>Subscription</span>
            <strong>${escapeHTML(currentSeller.subscription_status || "pending")}</strong>
          </div>

          <div class="gm-info-item">
            <span>Monthly Subscription</span>
            <strong>€10.00</strong>
          </div>

          <div class="gm-info-item">
            <span>Commission</span>
            <strong>3%</strong>
          </div>

          <div class="gm-info-item">
            <span>Expiration</span>
            <strong>${escapeHTML(formatDate(currentSeller.subscription_expires_at))}</strong>
          </div>

        </div>

        <div class="gm-subscription-action">
          ${
            active
              ? '<p class="gm-price">Your seller account is active.</p>'
              : currentSeller.is_approved
                ? '<button data-action="seller-subscription-payment" class="gm-button">Pay €10 Monthly Subscription with Stripe</button>'
                : '<p class="gm-muted">Your seller account is awaiting admin approval.</p>'
          }
        </div>

      </section>

      <!-- SHOPPING CART -->
      <section class="gm-panel gm-dashboard-card" id="gm-cart-panel">
        <div class="gm-section-heading">
          <div>
            <span class="gm-section-eyebrow">YOUR SHOPPING</span>
            <h2>Shopping Cart</h2>
          </div>
        </div>

        <div id="gm-cart-items"></div>

        <div class="gm-row gm-cart-footer">
          <strong id="gm-cart-total">Total: €0.00</strong>
          <button data-action="checkout">Place Order</button>
        </div>
      </section>

      <!-- ORDERS -->
      <section class="gm-panel gm-dashboard-card">
        <div class="gm-section-heading">
          <div>
            <span class="gm-section-eyebrow">ORDER MANAGEMENT</span>
            <h2>My Orders</h2>
          </div>
        </div>

        <div id="gm-my-orders">Loading orders...</div>
      </section>

      <!-- ADD PRODUCT -->
      <section class="gm-panel gm-dashboard-card gm-product-form-card">

        <div class="gm-section-heading">
          <div>
            <span class="gm-section-eyebrow">SELLER TOOLS</span>
            <h2>Add Product</h2>
            <p>Introduce a new product to the global marketplace.</p>
          </div>
        </div>

        <form id="gm-add-product-form" data-form="add-product">

          <div class="gm-form-grid">

            <div class="gm-form-field">
              <label>Product Name</label>
              <input name="name" required>
            </div>

            <div class="gm-form-field">
              <label>Price (EUR)</label>
              <input name="price_eur" type="number" min="0.01"
                     step="0.01" required>
            </div>

            <div class="gm-form-field">
              <label>Stock</label>
              <input name="stock" type="number" min="0" required>
            </div>

            <div class="gm-form-field">
              <label>Category</label>
              <input name="category" required>
            </div>

          </div>

          <div class="gm-form-field">
            <label>Description</label>
            <textarea name="description" rows="3"></textarea>
          </div>

          <div class="gm-form-field gm-upload-field">
            <label>Upload Product Images (Multiple)</label>
            <input
              name="image_file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
            >

            <p class="gm-muted">
              You can upload up to 5 images.
              Supported formats: JPG, PNG, WEBP.
              Maximum size: 5 MB per image.
            </p>

            <div id="gm-product-image-preview"></div>
          </div>

          <div class="gm-form-field">
            <label>Or Image URL (Optional)</label>
            <input name="image_url" type="url"
                   placeholder="https://example.com/image.jpg">
          </div>

          <button type="submit" ${active ? "" : "disabled"}>
            Add Product
          </button>

        </form>
      </section>

      <!-- MY PRODUCTS -->
      <section class="gm-panel gm-dashboard-card">
        <div class="gm-section-heading">
          <div>
            <span class="gm-section-eyebrow">YOUR INVENTORY</span>
            <h2>My Products</h2>
          </div>
        </div>

        <div id="gm-seller-products">Loading products...</div>
      </section>

      <!-- SHIPPING SETTINGS -->
      <section class="gm-panel gm-dashboard-card" id="gm-shipping-panel">

        <div class="gm-section-heading">
          <div>
            <span class="gm-section-eyebrow">DELIVERY MANAGEMENT</span>
            <h2>Shipping Settings</h2>
            <p>
              Set your shipping destinations, weight ranges,
              shipping fees and estimated delivery times.
            </p>
          </div>
        </div>

        <form data-form="shipping-rate">

          <div class="gm-form-grid">

            <div class="gm-form-field">
              <label>Destination Country</label>
              <select name="country_code" required>
                <option value="">Select country</option>
                <option value="HU">Hungary</option>
                <option value="DE">Germany</option>
                <option value="AT">Austria</option>
                <option value="FR">France</option>
                <option value="IT">Italy</option>
                <option value="ES">Spain</option>
                <option value="NL">Netherlands</option>
                <option value="BE">Belgium</option>
                <option value="PL">Poland</option>
                <option value="CZ">Czechia</option>
                <option value="SK">Slovakia</option>
                <option value="RO">Romania</option>
                <option value="BG">Bulgaria</option>
                <option value="GR">Greece</option>
                <option value="SE">Sweden</option>
                <option value="DK">Denmark</option>
                <option value="FI">Finland</option>
                <option value="IE">Ireland</option>
                <option value="PT">Portugal</option>
                <option value="LU">Luxembourg</option>
                <option value="HR">Croatia</option>
                <option value="SI">Slovenia</option>
                <option value="EE">Estonia</option>
                <option value="LV">Latvia</option>
                <option value="LT">Lithuania</option>
              </select>
            </div>

            <div class="gm-form-field">
              <label>Minimum Weight (kg)</label>
              <input name="min_weight_kg"
                     type="number" min="0"
                     step="0.001" value="0" required>
            </div>

            <div class="gm-form-field">
              <label>Maximum Weight (kg)</label>
              <input name="max_weight_kg"
                     type="number" min="0.001"
                     step="0.001" required>
            </div>

            <div class="gm-form-field">
              <label>Shipping Fee (EUR)</label>
              <input name="shipping_fee_eur"
                     type="number" min="0"
                     step="0.01" required>
            </div>

            <div class="gm-form-field">
              <label>Minimum Delivery Days</label>
              <input name="delivery_days_min"
                     type="number" min="1" required>
            </div>

            <div class="gm-form-field">
              <label>Maximum Delivery Days</label>
              <input name="delivery_days_max"
                     type="number" min="1" required>
            </div>

          </div>

          <button type="submit">
            Save Shipping Rate
          </button>

        </form>

        <div id="gm-seller-shipping-rates">
          Loading shipping rates...
        </div>

      </section>

      <!-- CUSTOMER REVIEWS -->
      <section class="gm-panel gm-dashboard-card">
        <div class="gm-section-heading">
          <div>
            <span class="gm-section-eyebrow">CUSTOMER FEEDBACK</span>
            <h2>Customer Reviews</h2>
          </div>
        </div>

        <div id="gm-seller-reviews">Loading reviews...</div>
      </section>

    </main>
  `;

// FLOATING SELLER PANELS
const sellerDashboard = app.querySelector(".gm-dashboard");

if (sellerDashboard) {
  const sellerPanels = [
    {
      element: sellerDashboard.querySelector(".gm-seller-summary"),
      label: "Seller Account"
    },
    {
      element: sellerDashboard.querySelector(
        "#gm-my-orders"
      )?.closest(".gm-dashboard-card"),
      label: "My Orders"
    },
    {
      element: sellerDashboard.querySelector(
        "#gm-add-product-form"
      )?.closest(".gm-dashboard-card"),
      label: "Add Product"
    },
    {
      element: sellerDashboard.querySelector(
        "#gm-seller-products"
      )?.closest(".gm-dashboard-card"),
      label: "My Products"
    },
    {
      element: sellerDashboard.querySelector("#gm-shipping-panel"),
      label: "Shipping Settings"
    },
    {
      element: sellerDashboard.querySelector(
        "#gm-seller-reviews"
      )?.closest(".gm-dashboard-card"),
      label: "Customer Reviews"
    }
  ].filter(item => item.element);

  setupFloatingPanels(sellerPanels, "Seller Dashboard");
}

renderFloatingCartButton();
renderCart();
loadMyOrders();
loadSellerProducts();
loadSellerReviews();
loadSellerShippingRates();


  // SELLER PRODUCT LIST

  async function loadSellerProducts() {
    const container = document.getElementById("gm-seller-products");

    if (!container || !currentSeller) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("seller_id", currentSeller.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = "<p>You have not added any products.</p>";
      return;
    }

    container.innerHTML = data.map(product => {
      const active = product.is_active === true;
      const stock = Number(product.stock || 0);
      const soldOut = stock <= 0;

      return `
        <article class="gm-card">
          <h3>${escapeHTML(getProductName(product))}</h3>

          <p>${money(getPrice(product))}</p>
          <p>Stock: ${stock}</p>

          <p>
            Approval:
            ${escapeHTML(product.approval_status || "pending")}
          </p>

          <p>
            Status:
            ${!active
              ? "Deactivated"
              : soldOut
                ? "Sold Out"
                : "Active"}
          </p>

          <button
            data-action="edit-product"
            data-id="${escapeHTML(product.id)}">
            Edit
          </button>

          <button
            class="gm-button secondary"
            data-action="toggle-product"
            data-id="${escapeHTML(product.id)}"
            data-value="${active ? "false" : "true"}">
            ${active ? "Deactivate" : "Activate"}
          </button>

          ${
            !soldOut
              ? `
                <button
                  class="gm-button secondary"
                  data-action="sold-out-product"
                  data-id="${escapeHTML(product.id)}">
                  Mark as Sold Out
                </button>
              `
              : ""
          }

          <button
            class="gm-button danger"
            data-action="delete-product"
            data-id="${escapeHTML(product.id)}">
            Delete
          </button>
        </article>
      `;
    }).join("");
  }


async function addSellerProduct(form) {
  if (!subscriptionIsActive(currentSeller)) {
    showMessage("Your seller subscription is not active.", "error");
    return;
  }

  const formData = new FormData(form);

  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const price = Number(formData.get("price_eur"));
  const stock = Number(formData.get("stock"));
  const category = String(formData.get("category") || "").trim();
  const imageUrl = String(formData.get("image_url") || "").trim();

  const imageFiles = formData
    .getAll("image_file")
    .filter(file => file instanceof File && file.size > 0);

  if (
    !name ||
    !category ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isInteger(stock) ||
    stock < 0
  ) {
    showMessage("Please enter valid product information.", "error");
    return;
  }

  if (imageFiles.length > 5) {
    showMessage("You can upload a maximum of 5 images.", "error");
    return;
  }

  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    showMessage(
      "Image URL must start with http:// or https://.",
      "error"
    );
    return;
  }

  const allowedTypes = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };

  for (const file of imageFiles) {
    if (!allowedTypes[file.type]) {
      showMessage(
        "Only JPG, PNG and WEBP images are supported.",
        "error"
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showMessage(
        "Each image must not exceed 5 MB.",
        "error"
      );
      return;
    }
  }

  const submitButton = form.querySelector('button[type="submit"]');

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Adding Product...";
  }

  const uploadedImagePaths = [];

  try {
    const finalImageUrls = [];

    // UPLOAD MULTIPLE IMAGES TO SUPABASE STORAGE

    if (imageFiles.length > 0) {
      for (let i = 0; i < imageFiles.length; i++) {
        const imageFile = imageFiles[i];

        showMessage(
          `Uploading image ${i + 1} of ${imageFiles.length}...`,
          "info"
        );

        const extension = allowedTypes[imageFile.type];

        const filePath =
          currentUser.id + "/" +
          Date.now() + "-" +
          Math.random().toString(36).slice(2) +
          "." + extension;

        const { data: uploadData, error: uploadError } =
          await supabase.storage
            .from("product-images")
            .upload(filePath, imageFile, {
              cacheControl: "3600",
              upsert: false,
              contentType: imageFile.type
            });

        if (uploadError) {
          throw new Error(
            "Image upload failed: " + uploadError.message
          );
        }

        uploadedImagePaths.push(uploadData.path);

        const { data: publicUrlData } = supabase.storage
          .from("product-images")
          .getPublicUrl(uploadData.path);

        const publicUrl = publicUrlData?.publicUrl;

        if (!publicUrl) {
          throw new Error("Could not generate an image URL.");
        }

        finalImageUrls.push(publicUrl);
      }
    } else if (imageUrl) {
      finalImageUrls.push(imageUrl);
    }

    // SAVE PRODUCT TO DATABASE

    const product = {
      seller_id: currentSeller.id,
      name,
      name_en: name,
      description,
      description_en: description,
      price: price,
      price_eur: price,
      stock,
      category,
      image_url: finalImageUrls[0] || null,
      image_urls: finalImageUrls,
      weight_kg: 0.5
    };

    const { error } = await supabase
      .from("products")
      .insert(product);

    if (error) {
      throw new Error(
        "Product could not be added: " + error.message
      );
    }

    showMessage(
      "Product submitted for admin approval.",
      "success"
    );

    form.reset();

    const preview = document.getElementById(
      "gm-product-image-preview"
    );

    if (preview) {
      preview.replaceChildren();
    }

    await loadSellerProducts();

  } catch (error) {
    console.error("GLOBAL MARKET product upload error:", error);

    // CLEANUP UPLOADED IMAGES IF SOMETHING FAILS

    if (uploadedImagePaths.length > 0) {
      const { error: cleanupError } = await supabase.storage
        .from("product-images")
        .remove(uploadedImagePaths);

      if (cleanupError) {
        console.error(
          "Image cleanup error:",
          cleanupError
        );
      }
    }

    showMessage(
      error.message || "Product could not be added.",
      "error"
    );

  } finally {
    if (submitButton && submitButton.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = "Add Product";
    }
  }
}

  
  // SELLER PRODUCT DELETE

  async function deleteSellerProduct(productId) {
    if (!currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    if (!window.confirm(
      "Delete this product permanently? Products with previous orders cannot be deleted."
    )) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .eq("seller_id", currentSeller.id);

    if (error) {
      if (
        error.code === "23503" ||
        error.message?.includes("order_items_product_id_fkey")
      ) {
        showMessage(
          "This product has previous orders and cannot be permanently deleted. Please deactivate it instead.",
          "error"
        );
      } else {
        showMessage(
          "Product could not be deleted: " + error.message,
          "error"
        );
      }
      return;
    }

    showMessage("Product deleted successfully.", "success");
    await loadSellerProducts();
  }

  // SELLER PRODUCT ACTIVATE / DEACTIVATE

  async function setSellerProductActive(productId, active) {
    if (!currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .update({ is_active: active })
      .eq("id", productId)
      .eq("seller_id", currentSeller.id)
      .select("id,is_active")
      .maybeSingle();

    if (error) {
      showMessage(
        "Product status could not be changed: " + error.message,
        "error"
      );
      return;
    }

    if (!data) {
      showMessage(
        "Product status was not changed. Check your seller permissions.",
        "error"
      );
      return;
    }

    showMessage(
      active
        ? "Product activated successfully."
        : "Product deactivated successfully.",
      "success"
    );

    await loadSellerProducts();
    await loadPublicProducts();
  }

  // SELLER PRODUCT SOLD OUT

  async function markSellerProductSoldOut(productId) {
    if (!currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    if (!window.confirm(
      "Mark this product as sold out? Its stock will become zero."
    )) {
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .update({ stock: 0 })
      .eq("id", productId)
      .eq("seller_id", currentSeller.id)
      .select("id,stock")
      .maybeSingle();

    if (error) {
      showMessage(
        "Could not update product stock: " + error.message,
        "error"
      );
      return;
    }

    if (!data) {
      showMessage(
        "Product stock was not changed. Check your seller permissions.",
        "error"
      );
      return;
    }

    showMessage("Product marked as sold out.", "success");
    await loadSellerProducts();
    await loadPublicProducts();
  }

  async function editSellerProduct(productId) {
    if (!currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    const { data: product, error } = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("seller_id", currentSeller.id)
      .single();

    if (error || !product) {
      showMessage("Product could not be loaded.", "error");
      return;
    }

    const newName = prompt("Product name:", product.name || "");
    if (newName === null) return;

    const newPrice = prompt(
      "Price in EUR:",
      String(getPrice(product))
    );
    if (newPrice === null) return;

    const newStock = prompt(
      "Stock quantity:",
      String(product.stock || 0)
    );
    if (newStock === null) return;

    const price = Number(newPrice);
    const stock = Number(newStock);

    if (
      !newName.trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      showMessage("Invalid product information.", "error");
      return;
    }

    const { error: updateError } = await supabase
      .from("products")
      .update({
        name: newName.trim(),
        name_en: newName.trim(),
        price: price,
        price_eur: price,
        stock
      })
      .eq("id", productId)
      .eq("seller_id", currentSeller.id);

    if (updateError) {
      showMessage(updateError.message, "error");
      return;
    }

    showMessage("Product updated.", "success");
    await loadSellerProducts();
    await loadPublicProducts();
  }

  // SELLER SHIPPING RATE MANAGEMENT

  async function loadSellerShippingRates() {
    const container = document.getElementById(
      "gm-seller-shipping-rates"
    );

    if (!container || !currentSeller) return;

    container.textContent = "Loading shipping rates...";

    const { data, error } = await supabase
      .from("shipping_rates")
      .select("*")
      .eq("seller_id", currentSeller.id)
      .order("country_code", { ascending: true })
      .order("min_weight_kg", { ascending: true });

    if (error) {
      container.textContent =
        "Could not load shipping rates: " + error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML =
        "<p>No shipping rates added yet.</p>";
      return;
    }

    container.innerHTML = `
      <h3>Saved Shipping Rates</h3>

      <div class="gm-shipping-rates-list">
        ${data.map(rate => `
          <article class="gm-card gm-shipping-rate">

            <h4>
              ${escapeHTML(rate.country_code)}
            </h4>

            <p>
              Weight:
              ${Number(rate.min_weight_kg).toFixed(3)}
              -
              ${Number(rate.max_weight_kg).toFixed(3)} kg
            </p>

            <p>
              Shipping Fee:
              ${money(rate.shipping_fee_eur)}
            </p>

            <p>
              Delivery:
              ${Number(rate.delivery_days_min)}
              -
              ${Number(rate.delivery_days_max)} days
            </p>

            <button
              type="button"
              class="gm-button danger"
              data-action="delete-shipping-rate"
              data-id="${escapeHTML(rate.id)}">
              Delete Shipping Rate
            </button>

          </article>
        `).join("")}
      </div>
    `;
  }


  async function saveSellerShippingRate(form) {
    if (!currentUser || !currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    const formData = new FormData(form);

    const countryCode = String(
      formData.get("country_code") || ""
    ).trim().toUpperCase();

    const minWeight = Number(
      formData.get("min_weight_kg")
    );

    const maxWeight = Number(
      formData.get("max_weight_kg")
    );

    const shippingFee = Number(
      formData.get("shipping_fee_eur")
    );

    const deliveryMin = Number(
      formData.get("delivery_days_min")
    );

    const deliveryMax = Number(
      formData.get("delivery_days_max")
    );

    if (
      !/^[A-Z]{2}$/.test(countryCode) ||
      !Number.isFinite(minWeight) ||
      !Number.isFinite(maxWeight) ||
      !Number.isFinite(shippingFee) ||
      !Number.isInteger(deliveryMin) ||
      !Number.isInteger(deliveryMax) ||
      minWeight < 0 ||
      maxWeight <= minWeight ||
      shippingFee < 0 ||
      deliveryMin < 1 ||
      deliveryMax < deliveryMin
    ) {
      showMessage(
        "Please enter valid shipping information.",
        "error"
      );
      return;
    }

    const submitButton = form.querySelector(
      'button[type="submit"]'
    );

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Saving...";
    }

    try {
      const shippingRate = {
        seller_id: currentSeller.id,
        country_code: countryCode,
        min_weight_kg: minWeight,
        max_weight_kg: maxWeight,
        shipping_fee_eur: shippingFee,
        delivery_days_min: deliveryMin,
        delivery_days_max: deliveryMax
      };

      const { error } = await supabase
        .from("shipping_rates")
        .insert(shippingRate);

      if (error) {
        throw error;
      }

      showMessage(
        "Shipping rate saved successfully.",
        "success"
      );

      form.reset();

      await loadSellerShippingRates();

    } catch (error) {
      console.error("Shipping rate save error:", error);

      showMessage(
        "Shipping rate could not be saved: " +
          error.message,
        "error"
      );

    } finally {
      if (submitButton && submitButton.isConnected) {
        submitButton.disabled = false;
        submitButton.textContent = "Save Shipping Rate";
      }
    }
  }


  async function deleteSellerShippingRate(rateId) {
    if (!currentUser || !currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    if (!window.confirm(
      "Delete this shipping rate permanently?"
    )) {
      return;
    }

    const { error } = await supabase
      .from("shipping_rates")
      .delete()
      .eq("id", rateId)
      .eq("seller_id", currentSeller.id);

    if (error) {
      showMessage(
        "Shipping rate could not be deleted: " +
          error.message,
        "error"
      );
      return;
    }

    showMessage(
      "Shipping rate deleted successfully.",
      "success"
    );

    await loadSellerShippingRates();
  }

  // SELLER REVIEW MANAGEMENT

  async function loadSellerReviews() {
    const container = document.getElementById("gm-seller-reviews");
    if (!container || !currentSeller) return;

    container.textContent = "Loading reviews...";

    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id,name,name_en")
      .eq("seller_id", currentSeller.id);

    if (productsError) {
      container.textContent = "Could not load products: " + productsError.message;
      return;
    }

    const productIds = (products || []).map(product => product.id);

    if (!productIds.length) {
      container.innerHTML = "<p>No product reviews yet.</p>";
      return;
    }

    const productNames = {};
    (products || []).forEach(product => {
      productNames[String(product.id)] =
        product.name_en || product.name || "Product";
    });

    const { data: reviews, error } = await supabase
      .from("product_reviews")
      .select("id,product_id,buyer_name,rating,comment,created_at,seller_reply,seller_replied_at")
      .in("product_id", productIds)
      .eq("is_visible", true)
      .eq("moderation_status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load reviews: " + error.message;
      return;
    }

    if (!reviews || !reviews.length) {
      container.innerHTML = "<p>No approved customer reviews yet.</p>";
      return;
    }

    container.innerHTML = reviews.map(review => `
      <article class="gm-review gm-review-approved">
        <strong>${escapeHTML(productNames[String(review.product_id)] || "Product")}</strong>
        <p class="gm-muted">
          Buyer: ${escapeHTML(review.buyer_name || "Verified buyer")}
        </p>
        <div class="gm-rating">${renderStars(review.rating)}</div>
        <p class="gm-review-text">${escapeHTML(review.comment)}</p>
        <p class="gm-muted">${escapeHTML(formatDate(review.created_at))}</p>

        ${
          review.seller_reply
            ? `
              <div class="gm-review">
                <strong>Your current reply</strong>
                <p class="gm-review-text">${escapeHTML(review.seller_reply)}</p>
                <p class="gm-muted">${escapeHTML(formatDate(review.seller_replied_at))}</p>
              </div>
            `
            : ""
        }

        <form data-form="seller-review-reply">
          <input type="hidden" name="review_id"
                 value="${escapeHTML(review.id)}">

          <label>${review.seller_reply ? "Update your reply" : "Reply to this review"}</label>
          <textarea name="reply" rows="3" maxlength="2000"
                    required>${escapeHTML(review.seller_reply || "")}</textarea>

          <button type="submit">
            ${review.seller_reply ? "Update Reply" : "Send Reply"}
          </button>
        </form>
      </article>
    `).join("");
  }

  async function submitSellerReviewReply(form) {
    if (!currentUser || !currentSeller) {
      showMessage("Seller account not found.", "error");
      return;
    }

    const formData = new FormData(form);
    const reviewId = String(formData.get("review_id") || "");
    const reply = String(formData.get("reply") || "").trim();

    if (!reviewId || !reply || reply.length > 2000) {
      showMessage("Reply must contain 1 to 2000 characters.", "error");
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    if (button) {
      button.disabled = true;
      button.textContent = "Sending...";
    }

    const { error } = await supabase.rpc("gm_seller_reply_product_review", {
      p_review_id: reviewId,
      p_reply: reply
    });

    if (error) {
      showMessage("Reply could not be saved: " + error.message, "error");

      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = "Send Reply";
      }
      return;
    }

    showMessage("Seller reply saved successfully.", "success");
    await loadSellerReviews();
    await loadPublicProducts();
  }

// ADMIN DASHBOARD

async function adminScreen() {
  app.innerHTML = `
    ${header("Admin Dashboard")}

    <section class="gm-panel">
      <div class="gm-row">
        <h2>Administration</h2>

        <button data-action="logout" class="gm-button secondary">
          Sign Out
        </button>
      </div>

      <div class="gm-admin-navigation">
        <button data-action="admin-orders" class="gm-button">
          Orders
        </button>

        <button data-action="admin-sellers" class="gm-button">
          Sellers
        </button>

        <button data-action="admin-products" class="gm-button">
          Products
        </button>

        <button data-action="admin-reviews" class="gm-button">
          Reviews
        </button>
      </div>
    </section>

    <section class="gm-panel" id="gm-admin-content">
      Select an administration section.
    </section>
  `;

  const adminContent = document.getElementById("gm-admin-content");

  setupFloatingPanels(
    [
      {
        label: "Administration",
        element: adminContent
      }
    ],
    "Admin Dashboard"
  );
}

  // ADMIN ORDERS

  async function loadAdminOrders() {
    const container = document.getElementById("gm-admin-content");
    if (!container) return;

    container.textContent = "Loading orders...";

    const { data: orders, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!orders || !orders.length) {
      container.innerHTML = "<p>No orders found.</p>";
      return;
    }

    container.innerHTML = `
      <h2>Manage Orders</h2>

      <div class="gm-table-wrap">
        <table class="gm-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            ${orders.map(order => {
              const statuses = [
                "pending",
                "paid",
                "confirmed",
                "processing",
                "shipped",
                "delivered"
              ];

              const canCancel = [
                "pending",
                "confirmed",
                "processing"
              ].includes(order.status);

              return `
                <tr>
                  <td>${escapeHTML(String(order.id).slice(0, 8))}</td>

                  <td>
                    ${escapeHTML(order.recipient_name || "")}<br>
                    ${escapeHTML(order.phone || "")}<br>
                    ${escapeHTML(order.address_line1 || "")}<br>
                    ${escapeHTML(order.city || "")}
                  </td>

                  <td>${money(order.total)}</td>

                  <td>
                    ${
                      order.status === "cancelled"
                        ? "Cancelled"
                        : `
                          <select id="gm-order-status-${escapeHTML(order.id)}">
                            ${statuses.map(status => `
                              <option value="${status}"
                                ${status === order.status ? "selected" : ""}>
                                ${status}
                              </option>
                            `).join("")}
                          </select>
                        `
                    }
                  </td>

                  <td>
                    ${
                      order.status !== "cancelled"
                        ? `
                          <button data-action="update-order"
                                  data-id="${escapeHTML(order.id)}">
                            Save
                          </button>
                        `
                        : ""
                    }

                    ${
                      canCancel
                        ? `
                          <button class="gm-button danger"
                                  data-action="cancel-order"
                                  data-id="${escapeHTML(order.id)}">
                            Cancel Order
                          </button>
                        `
                        : ""
                    }
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function updateOrderStatus(orderId) {
    const select = document.getElementById("gm-order-status-" + orderId);
    if (!select) return;

    const allowedStatuses = [
      "pending",
      "paid",
      "confirmed",
      "processing",
      "shipped",
      "delivered"
    ];

    if (!allowedStatuses.includes(select.value)) {
      showMessage("Invalid order status.", "error");
      return;
    }

    const { error } = await supabase
      .from("orders")
      .update({ status: select.value })
      .eq("id", orderId);

    if (error) {
      showMessage("Could not update order: " + error.message, "error");
      return;
    }

    showMessage("Order status updated.", "success");
    await loadAdminOrders();
  }

  // ONLY ADMIN CAN CANCEL ORDERS THROUGH THIS RPC

  async function cancelOrder(orderId) {
    if (!window.confirm(
      "Are you sure you want to cancel this order? Inventory will be restored."
    )) {
      return;
    }

    const { error } = await supabase.rpc("gm_admin_cancel_order_v1", {
      p_order_id: orderId
    });

    if (error) {
      showMessage("Order cancellation failed: " + error.message, "error");
      return;
    }

    showMessage("Order cancelled successfully.", "success");
    await loadAdminOrders();
  }

  // ADMIN SELLERS

  async function loadAdminSellers() {
    const container = document.getElementById("gm-admin-content");
    if (!container) return;

    container.textContent = "Loading sellers...";

    const { data, error } = await supabase
      .from("sellers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = "<p>No sellers found.</p>";
      return;
    }

    container.innerHTML = `
      <h2>Manage Sellers</h2>

      ${data.map(seller => `
        <article class="gm-card">
          <h3>${escapeHTML(seller.store_name || "Unnamed Store")}</h3>

          <p>Country: ${escapeHTML(seller.country || "")}</p>

          <p>
            Approval: ${seller.is_approved ? "Approved" : "Pending"}
          </p>

          <p>
            Subscription:
            ${escapeHTML(seller.subscription_status || "pending")}
          </p>

          <p>
            Expiration:
            ${escapeHTML(formatDate(seller.subscription_expires_at))}
          </p>

          <button data-action="seller-approve"
                  data-id="${escapeHTML(seller.id)}"
                  data-value="${seller.is_approved ? "false" : "true"}">
            ${seller.is_approved ? "Reject Seller" : "Approve Seller"}
          </button>

          <button data-action="seller-activate"
                  data-id="${escapeHTML(seller.id)}">
            Activate Subscription
          </button>

          <button data-action="seller-suspend"
                  data-id="${escapeHTML(seller.id)}">
            Suspend Subscription
          </button>
        </article>
      `).join("")}
    `;
  }

  async function setSellerApproval(sellerId, approved) {
    const { error } = await supabase.rpc(
      "gm_admin_set_seller_approval",
      {
        p_seller_id: sellerId,
        p_approved: approved
      }
    );

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    showMessage("Seller approval updated.", "success");
    await loadAdminSellers();
  }

  async function activateSeller(sellerId) {
    const { error } = await supabase.rpc(
      "gm_admin_activate_seller_subscription",
      {
        p_seller_id: sellerId
      }
    );

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    showMessage("Seller subscription activated.", "success");
    await loadAdminSellers();
  }

  async function suspendSeller(sellerId) {
    if (!window.confirm("Suspend this seller subscription?")) return;

    const { error } = await supabase.rpc(
      "gm_admin_suspend_seller_subscription",
      {
        p_seller_id: sellerId
      }
    );

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    showMessage("Seller subscription suspended.", "success");
    await loadAdminSellers();
  }

  // ADMIN PRODUCTS

  async function loadAdminProducts() {
    const container = document.getElementById("gm-admin-content");
    if (!container) return;

    container.textContent = "Loading products...";

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = `
      <h2>Manage Products</h2>

      ${data.map(product => `
        <article class="gm-card">
          <h3>${escapeHTML(getProductName(product))}</h3>
          <p>${money(getPrice(product))}</p>

          <p>
            Approval: ${escapeHTML(product.approval_status || "pending")}
          </p>

          <p>Active: ${product.is_active ? "Yes" : "No"}</p>

          ${
            product.approval_status !== "approved"
              ? `
                <button data-action="product-approve"
                        data-id="${escapeHTML(product.id)}">
                  Approve Product
                </button>
              `
              : ""
          }

          <button type="button"
                  class="gm-button danger"
                  data-action="admin-delete-product"
                  data-id="${escapeHTML(product.id)}">
            Delete Product
          </button>
        </article>
      `).join("")}
    `;
  }

  // SECURE ADMIN PRODUCT APPROVAL

  async function approveProduct(productId) {
    const { error } = await supabase.rpc(
      "gm_admin_set_product_approval",
      {
        p_product_id: productId,
        p_status: "approved"
      }
    );

    if (error) {
      showMessage("Product approval failed: " + error.message, "error");
      return;
    }

    showMessage("Product approved successfully.", "success");
    await loadAdminProducts();
    await loadPublicProducts();
  }

  // ADMIN PRODUCT DELETE

  async function deleteAdminProduct(productId) {
    if (!window.confirm(
      "Delete this product permanently? Products with previous orders cannot be deleted."
    )) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId);

    if (error) {
      if (
        error.code === "23503" ||
        error.message?.includes("order_items_product_id_fkey")
      ) {
        showMessage(
          "This product is linked to an existing order and cannot be deleted. Deactivate it instead.",
          "error"
        );
      } else {
        showMessage(
          "Product could not be deleted: " + error.message,
          "error"
        );
      }
      return;
    }

    showMessage("Product deleted successfully.", "success");
    await loadAdminProducts();
    await loadPublicProducts();
  }

  // ADMIN REVIEW MODERATION

  async function loadAdminReviews() {
    const container = document.getElementById("gm-admin-content");
    if (!container) return;

    container.textContent = "Loading product reviews...";

    const { data: reviews, error } = await supabase
      .from("product_reviews")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent =
        "Could not load reviews: " + error.message;
      return;
    }

    if (!reviews || !reviews.length) {
      container.innerHTML = "<h2>Manage Reviews</h2><p>No reviews found.</p>";
      return;
    }

    const productIds = [...new Set(
      reviews.map(review => review.product_id).filter(Boolean)
    )];

    const productNames = {};

    if (productIds.length) {
      const { data: products, error: productsError } = await supabase
        .from("products")
        .select("id,name,name_en")
        .in("id", productIds);

      if (productsError) {
        console.error("Admin review product lookup error:", productsError);
      } else {
        (products || []).forEach(product => {
          productNames[String(product.id)] =
            product.name_en || product.name || "Product";
        });
      }
    }

    container.innerHTML = `
      <h2>Manage Product Reviews</h2>

      <p class="gm-muted">
        Review and approve or reject customer reviews.
      </p>

      ${reviews.map(review => {
        const status = review.moderation_status || "pending";
        const statusClass = [
          "pending",
          "approved",
          "rejected"
        ].includes(status) ? status : "pending";

        return `
          <article class="gm-card gm-review-${statusClass}">
            <h3>${escapeHTML(productNames[String(review.product_id)] || "Product")}</h3>

            <p>
              <strong>Buyer:</strong>
              ${escapeHTML(review.buyer_name || "Verified buyer")}
            </p>

            <p class="gm-rating">${renderStars(review.rating)}</p>

            <p class="gm-review-text">${escapeHTML(review.comment)}</p>

            <p class="gm-muted">
              Submitted: ${escapeHTML(formatDate(review.created_at))}
            </p>

            <p>
              <strong>Status:</strong>
              ${escapeHTML(status)}
            </p>

            <p>
              <strong>Verified purchase:</strong>
              ${review.verified_purchase ? "Yes" : "No"}
            </p>

            ${
              review.seller_reply
                ? `
                  <div class="gm-review">
                    <strong>Seller reply</strong>
                    <p class="gm-review-text">${escapeHTML(review.seller_reply)}</p>
                  </div>
                `
                : ""
            }

            <button data-action="moderate-review"
                    data-id="${escapeHTML(review.id)}"
                    data-value="approved"
                    ${status === "approved" ? "disabled" : ""}>
              Approve
            </button>

            <button class="gm-button danger"
                    data-action="moderate-review"
                    data-id="${escapeHTML(review.id)}"
                    data-value="rejected"
                    ${status === "rejected" ? "disabled" : ""}>
              Reject
            </button>
          </article>
        `;
      }).join("")}
    `;
  }

  async function moderateProductReview(reviewId, action) {
    if (!["approved", "rejected"].includes(action)) {
      showMessage("Invalid review moderation action.", "error");
      return;
    }

    const confirmation = action === "approved"
      ? "Approve this customer review and make it public?"
      : "Reject this customer review?";

    if (!window.confirm(confirmation)) return;

    const { error } = await supabase.rpc(
      "gm_admin_moderate_product_review",
      {
        p_review_id: reviewId,
        p_action: action
      }
    );

    if (error) {
      showMessage("Review moderation failed: " + error.message, "error");
      return;
    }

    showMessage(
      action === "approved"
        ? "Review approved and published."
        : "Review rejected.",
      "success"
    );

    await loadAdminReviews();
    await loadPublicProducts();
  }

  // PROFILE AND AUTHENTICATION

  async function loadOrCreateProfile(user) {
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

    const fullName = user.user_metadata?.full_name || "";

    // Never assign admin role from browser code.
    // Database default role must remain buyer.
    const { data: newProfile, error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        full_name: fullName
      })
      .select()
      .single();

    if (insertError) throw insertError;

    currentProfile = newProfile;
    return newProfile;
  }

async function loadDashboard() {
  if (!currentUser) {
    document.body.classList.remove("gm-account-active");

    currentProfile = null;
    currentSeller = null;

    app.innerHTML = "";
    return;
  }

  document.body.classList.add("gm-account-active");

  try {
    const profile = await loadOrCreateProfile(currentUser);

    if (profile.role === "admin") {
      currentSeller = null;
      await adminScreen();
      await loadAdminOrders();
      return;
    }

    const { data: seller, error: sellerError } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (sellerError) throw sellerError;

    if (seller) {
      currentSeller = seller;
      sellerScreen();
      return;
    }

    currentSeller = null;
    buyerScreen();

  } catch (error) {
    console.error("Dashboard error:", error);

    showMessage(
      error.message || "Could not load dashboard.",
      "error"
    );
  }
}
  async function signIn(form) {
    const formData = new FormData(form);

    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    currentUser = data.user;
    await loadDashboard();
  }

  async function registerAccount(form) {
    const formData = new FormData(form);

    const fullName = String(
      formData.get("full_name") || ""
    ).trim();

    const email = String(
      formData.get("email") || ""
    ).trim();

    const password = String(
      formData.get("password") || ""
    );

    if (password.length < 8) {
      showMessage(
        "Password must contain at least 8 characters.",
        "error"
      );
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName
        }
      }
    });

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    if (data.user && data.session) {
      currentUser = data.user;
      await loadDashboard();
    } else {
      showMessage(
        "Registration successful. Please check your email to confirm your account.",
        "success"
      );
    }
  }

  async function sendPasswordReset(form) {
    const formData = new FormData(form);

    const email = String(
      formData.get("email") || ""
    ).trim();

    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: window.location.origin + "/"
      }
    );

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    showMessage("Password reset email sent.", "success");
  }

  async function updateRecoveredPassword(form) {
    const formData = new FormData(form);

    const password = String(
      formData.get("password") || ""
    );

    const confirmPassword = String(
      formData.get("confirm_password") || ""
    );

    if (password.length < 8) {
      showMessage(
        "Password must contain at least 8 characters.",
        "error"
      );
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Passwords do not match.", "error");
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password
    });

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    showMessage("Password updated successfully.", "success");

    window.history.replaceState({}, document.title, "/");

    const { data } = await supabase.auth.getUser();
    currentUser = data.user;

    await loadDashboard();
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage(error.message, "error");
      return;
    }

    currentUser = null;
    currentProfile = null;
    currentSeller = null;

    authScreen();
  }

  // SELLER SUBSCRIPTION STRIPE CHECKOUT

  async function startSellerSubscriptionCheckout() {
    if (!currentUser || !currentSeller) {
      showMessage("Please sign in to continue.", "error");
      return;
    }

    if (currentSeller.is_approved !== true) {
      showMessage("Your seller account must be approved before payment.", "error");
      return;
    }

    if (subscriptionIsActive(currentSeller)) {
      showMessage("Your seller subscription is already active.", "info");
      return;
    }

    const button = document.querySelector(
      '[data-action="seller-subscription-payment"]'
    );

    if (button) {
      button.disabled = true;
      button.textContent = "Connecting to Stripe...";
    }

    try {
      const { data, error } = await supabase.functions.invoke(
        "stripe-create-seller-subscription",
        { body: {} }
      );

      if (error) throw error;

      if (!data?.checkout_url) {
        throw new Error("Stripe Checkout URL was not returned.");
      }

      window.location.assign(data.checkout_url);
    } catch (error) {
      console.error("Seller subscription checkout error:", error);

      showMessage(
        "Could not start subscription payment: " +
          (error.message || "Unknown error"),
        "error"
      );

      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = "Pay €10 Monthly Subscription with Stripe";
      }
    }
  }

  // ACTION HANDLER

  async function handleAction(button, event) {
    const action = button.dataset.action;
    const id = button.dataset.id;
if (action === "add-cart") {
  event.preventDefault();
}
    switch (action) {
      case "add-cart":
        addToCart(id);
        break;
        
case "select-product-size":
  selectProductSize(button);
  break;

      case "cart-plus":
        changeCartQuantity(id, 1);
        break;

      case "cart-minus":
        changeCartQuantity(id, -1);
        break;

      case "remove-cart":
        removeFromCart(id);
        break;

      case "checkout":
        checkout();
        break;
      case "close-cart": {
        gmCartOpen = false;

        const panel = document.getElementById("gm-cart-panel");

        if (panel) {
          panel.style.display = "none";
        }

        break;
      }
      case "cancel-checkout":
        cancelCheckout();
        break;

      case "logout":
        await signOut();
        break;
case "login":
  authScreen("login");
  app.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
  break;
      case "seller-subscription-payment":
        await startSellerSubscriptionCheckout();
        break;

      case "seller-registration":
        await loadSellerDashboard();
        break;

      case "back-dashboard":
        await loadDashboard();
        break;

      case "edit-product":
        await editSellerProduct(id);
        break;

      case "delete-product":
        await deleteSellerProduct(id);
        break;
case "delete-shipping-rate":
  await deleteSellerShippingRate(id);
  break;
      case "toggle-product":
        await setSellerProductActive(
          id,
          button.dataset.value === "true"
        );
        break;

      case "sold-out-product":
        await markSellerProductSoldOut(id);
        break;

      case "admin-orders":
        await loadAdminOrders();
        document.querySelector("#gm-floating-dock button")?.click();
        break;

      case "admin-sellers":
        await loadAdminSellers();
        document.querySelector("#gm-floating-dock button")?.click();
        break;

      case "admin-products":
        await loadAdminProducts();
        document.querySelector("#gm-floating-dock button")?.click();
        break;

      case "admin-reviews":
        await loadAdminReviews();
        document.querySelector("#gm-floating-dock button")?.click();
        break;


      case "moderate-review":
        await moderateProductReview(id, button.dataset.value);
        break;

      case "toggle-product-reviews":
        await toggleProductReviews(id);
        break;
        
case "view-product-image":
  openProductImage(button.dataset.url, button);
  break;

case "select-product-image":
  selectProductImage(button);
  break;

case "close-product-image":
  closeProductImage();
  break;

      case "update-order":
        await updateOrderStatus(id);
        break;

      case "cancel-order":
        await cancelOrder(id);
        break;

      case "seller-approve":
        await setSellerApproval(
          id,
          button.dataset.value === "true"
        );
        break;

      case "seller-activate":
        await activateSeller(id);
        break;

      case "seller-suspend":
        await suspendSeller(id);
        break;

      case "product-approve":
        await approveProduct(id);
        break;

      case "admin-delete-product":
        await deleteAdminProduct(id);
        break;
    }
  }
  
function selectProductImage(button) {
  const url = button.dataset.url;

  if (
    typeof url !== "string" ||
    !/^https?:\/\//i.test(url)
  ) {
    return;
  }

  const gallery = button.closest(".gm-product-gallery-view");
  if (!gallery) return;

  const mainButton = gallery.querySelector(
    ".gm-main-product-image"
  );

  const mainImage = mainButton?.querySelector("img");

  if (!mainButton || !mainImage) return;

  mainImage.src = url;
  mainButton.dataset.url = url;
}


let gmLightboxImages = [];
let gmLightboxIndex = 0;

function openProductImage(url, sourceButton) {
  if (
    typeof url !== "string" ||
    !/^https?:\/\//i.test(url)
  ) {
    return;
  }

  // Close the old viewer before setting new image data.
  document.getElementById("gm-image-lightbox")?.remove();

  const gallery =
  sourceButton?.closest(".gm-product-gallery-view") ||
  document.querySelector(".gm-product-gallery-view");

  const mainButton = gallery?.querySelector(
    ".gm-main-product-image"
  );

  const mainUrl = mainButton?.dataset.url || url;

  const thumbnailUrls = gallery
    ? Array.from(
        gallery.querySelectorAll(".gm-product-thumbnails button")
      )
        .map(button => button.dataset.url)
        .filter(src =>
          typeof src === "string" &&
          /^https?:\/\//i.test(src)
        )
    : [];

  gmLightboxImages = [...new Set(
    thumbnailUrls.length
      ? thumbnailUrls
      : [mainUrl || url]
  )];

  gmLightboxIndex = gmLightboxImages.indexOf(url);

  if (gmLightboxIndex < 0) {
    gmLightboxIndex = 0;
  }

  const overlay = document.createElement("div");
  overlay.id = "gm-image-lightbox";

  overlay.style.cssText = `
    position:fixed;
    inset:0;
    z-index:99999;
    background:rgba(0,0,0,0.94);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:55px 20px;
  `;

  overlay.innerHTML = `
    <button
      type="button"
      data-lightbox="close"
      aria-label="Close image"
      style="
        position:absolute;
        top:15px;
        right:15px;
        font-size:32px;
        color:white;
        background:transparent;
        border:0;
        cursor:pointer;
      "
    >×</button>

    <button
      type="button"
      data-lightbox="previous"
      aria-label="Previous image"
      style="
        position:absolute;
        left:12px;
        top:50%;
        transform:translateY(-50%);
        font-size:38px;
        color:white;
        background:rgba(255,255,255,0.15);
        border:0;
        border-radius:50%;
        width:48px;
        height:48px;
        cursor:pointer;
      "
    >‹</button>

    <img
      id="gm-lightbox-image"
      alt="Enlarged product image"
      style="
        max-width:100%;
        max-height:85vh;
        object-fit:contain;
        border-radius:8px;
      "
    >

    <button
      type="button"
      data-lightbox="next"
      aria-label="Next image"
      style="
        position:absolute;
        right:12px;
        top:50%;
        transform:translateY(-50%);
        font-size:38px;
        color:white;
        background:rgba(255,255,255,0.15);
        border:0;
        border-radius:50%;
        width:48px;
        height:48px;
        cursor:pointer;
      "
    >›</button>

    <div
      id="gm-lightbox-counter"
      style="
        position:absolute;
        bottom:18px;
        color:white;
        font-size:14px;
      "
    ></div>
  `;

  document.body.appendChild(overlay);

  function updateLightboxImage() {
    const image = overlay.querySelector("#gm-lightbox-image");
    const counter = overlay.querySelector("#gm-lightbox-counter");

    if (!image || !counter || !gmLightboxImages.length) return;

    image.src = gmLightboxImages[gmLightboxIndex];

    counter.textContent =
      `${gmLightboxIndex + 1} / ${gmLightboxImages.length}`;

    const previous = overlay.querySelector(
      '[data-lightbox="previous"]'
    );

    const next = overlay.querySelector(
      '[data-lightbox="next"]'
    );

    const multiple = gmLightboxImages.length > 1;

    previous.style.display = multiple ? "block" : "none";
    next.style.display = multiple ? "block" : "none";
  }

  overlay.addEventListener("click", event => {
    const action = event.target.closest(
      "[data-lightbox]"
    )?.dataset.lightbox;

    if (action === "close") {
      closeProductImage();
    }

    if (action === "previous") {
      gmLightboxIndex =
        (gmLightboxIndex - 1 + gmLightboxImages.length) %
        gmLightboxImages.length;

      updateLightboxImage();
    }

    if (action === "next") {
      gmLightboxIndex =
        (gmLightboxIndex + 1) % gmLightboxImages.length;

      updateLightboxImage();
    }

    if (event.target === overlay) {
      closeProductImage();
    }
  });

  updateLightboxImage();
}

function closeProductImage() {
  document.getElementById("gm-image-lightbox")?.remove();
  gmLightboxImages = [];
  gmLightboxIndex = 0;
}


// PRODUCT IMAGE PREVIEW

app.addEventListener("change", event => {
  const input = event.target;

  if (!input.matches('input[name="image_file"]')) return;

  const preview = document.getElementById(
    "gm-product-image-preview"
  );

  if (!preview) return;

  preview.replaceChildren();

  const file = input.files?.[0];

  if (!file) return;

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    input.value = "";
    showMessage(
      "Please select a JPG, PNG or WEBP image.",
      "error"
    );
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    input.value = "";
    showMessage(
      "Image size must not exceed 5 MB.",
      "error"
    );
    return;
  }

  const image = document.createElement("img");

  image.src = URL.createObjectURL(file);
  image.alt = "Product image preview";

  image.style.cssText =
    "width:100%;max-width:250px;height:180px;" +
    "object-fit:cover;border-radius:8px;margin:8px 0;";

  preview.appendChild(image);
});
  // FORM HANDLER

  app.addEventListener("submit", async event => {
    const form = event.target;

    if (!form.matches("form[data-form]")) return;

    event.preventDefault();

    const formType = form.dataset.form;

    try {
      switch (formType) {
        case "login":
          await signIn(form);
          break;

        case "register":
          await registerAccount(form);
          break;

        case "password-reset":
          await sendPasswordReset(form);
          break;

        case "recovery":
          await updateRecoveredPassword(form);
          break;

        case "checkout":
          await submitCheckout(form);
          break;

        case "seller-registration":
          await submitSellerRegistration(form);
          break;

        case "add-product":
          await addSellerProduct(form);
          break;
case "shipping-rate":
  await saveSellerShippingRate(form);
  break;
        case "product-review":
          await submitProductReview(form);
          break;

        case "seller-review-reply":
          await submitSellerReviewReply(form);
          break;
      }
    } catch (error) {
      console.error("GLOBAL MARKET form error:", error);

      showMessage(
        error.message || "An unexpected error occurred.",
        "error"
      );
    }
  });

  // GLOBAL MARKET CLICK HANDLER - PREVENT CART PAGE JUMP
  document.addEventListener("click", async event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    
    // OPEN LOGIN AND AUTH SCREENS
    const loginButton = target.closest("#gm-open-login");

    if (loginButton) {
      event.preventDefault();
      authScreen("login");
      app.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const authButton = target.closest("[data-auth-view]");

    if (authButton) {
      event.preventDefault();
      authScreen(authButton.dataset.authView);
      app.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const button = target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    // Save current page position before adding to cart
    const savedScrollY = window.scrollY;

    if (action === "add-cart") {
      event.preventDefault();
    }

    try {
      await handleAction(button, event);
    } catch (error) {
      console.error("GLOBAL MARKET action error:", error);

      showMessage(
        error.message || "An unexpected error occurred.",
        "error"
      );
    } finally {
      if (action === "add-cart") {
        requestAnimationFrame(() => {
          window.scrollTo({
            top: savedScrollY,
            behavior: "instant"
          });
        });
      }
    }
  });

  // STRIPE PAYMENT RETURN

  async function handleStripeReturn() {
    const params = new URLSearchParams(window.location.search);

    const sellerSubscription = params.get("seller_subscription");
    const payment = params.get("payment");

    function cleanPaymentUrl() {
      const url = new URL(window.location.href);

      url.searchParams.delete("payment");
      url.searchParams.delete("session_id");
      url.searchParams.delete("order_id");
      url.searchParams.delete("seller_subscription");

      window.history.replaceState(
        {},
        document.title,
        url.pathname + url.search + url.hash
      );
    }

    // SELLER SUBSCRIPTION RETURN

    if (
      sellerSubscription === "success" ||
      sellerSubscription === "cancelled"
    ) {
      if (!currentUser) {
        showMessage("Please sign in to check your subscription.", "error");
        return;
      }

      if (sellerSubscription === "cancelled") {
        cleanPaymentUrl();

        showMessage(
          "Subscription payment was cancelled. Your seller subscription is still pending.",
          "info"
        );

        await loadSellerDashboard();
        return;
      }

      cleanPaymentUrl();

      showMessage(
        "Payment received by Stripe. We are waiting for subscription confirmation.",
        "info"
      );

      await loadSellerDashboard();
      return;
    }

    // BUYER ORDER PAYMENT RETURN

    if (payment !== "success" && payment !== "cancelled") {
      return;
    }

    if (!currentUser) {
      showMessage("Please sign in to view your order.", "error");
      return;
    }

    if (payment === "cancelled") {
      showMessage(
        "Payment was cancelled. Your order is still pending. You can try again.",
        "info"
      );

      cleanPaymentUrl();
      await loadMyOrders();
      return;
    }

    const sessionId = params.get("session_id");

    if (!sessionId) {
      showMessage("Stripe session information is missing.", "error");
      return;
    }

    let pendingOrder;

    try {
      pendingOrder = JSON.parse(
        localStorage.getItem(PENDING_ORDER_KEY) || "null"
      );
    } catch {
      pendingOrder = null;
    }

    if (
      !pendingOrder ||
      pendingOrder.user_id !== currentUser.id ||
      !pendingOrder.order_id
    ) {
      showMessage(
        "Payment returned, but the pending order could not be identified.",
        "error"
      );
      return;
    }

    // Wait for the Stripe webhook to confirm payment.

    for (let attempt = 0; attempt < 12; attempt++) {
      const { data: order, error } = await supabase
        .from("orders")
        .select("id,status")
        .eq("id", pendingOrder.order_id)
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) {
        console.error("Payment status check error:", error);
        break;
      }

      if (order?.status === "paid") {
        cart = {};
        saveCart();

        localStorage.removeItem(PENDING_ORDER_KEY);

        cleanPaymentUrl();

        renderCart();
        await loadMyOrders();

        showMessage(
          "Payment successful! Your order has been confirmed.",
          "success"
        );
        return;
      }

      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    showMessage(
      "Your payment is being confirmed. Your cart has been kept. Please refresh My Orders shortly.",
      "info"
    );
  }
let recoveryMode = false;
  // APPLICATION STARTUP


async function startGlobalMarket() {
  pageStyles();

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    console.error("Session error:", error);

    currentUser = null;
    document.body.classList.remove("gm-account-active");

    app.innerHTML = "";

    await loadPublicProducts();
    return;
  }

  currentUser = data.session?.user || null;

  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, "")
  );

  const isRecovery =
    recoveryMode ||
    searchParams.get("type") === "recovery" ||
    hashParams.get("type") === "recovery";

  if (isRecovery) {
    recoveryMode = true;
    recoveryScreen();
    return;
  }

  await loadPublicProducts();
  await loadDashboard();
  await handleStripeReturn();
}

  // AUTH STATE LISTENER

  supabase.auth.onAuthStateChange((event, session) => {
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

    authScreen();
  }
});

  // START APPLICATION

  startGlobalMarket().catch(error => {
    console.error("GLOBAL MARKET startup error:", error);

    app.innerHTML = `
      <section class="gm-panel">
        <h2>Application Error</h2>
        <p>${escapeHTML(
          error.message || "Could not start application."
        )}</p>
      </section>
    `;
  });

})();
