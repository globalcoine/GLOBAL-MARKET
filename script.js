
(() => {
  "use strict";

  // ==========================================
  // GLOBAL MARKET - COMPLETE APPLICATION
  // PART 1 OF 3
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

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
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
        ).getTime()
      : 0;

    return (
      seller.is_approved === true &&
      seller.subscription_status === "active" &&
      Number.isFinite(expiry) &&
      expiry > Date.now()
    );
  }

  function isValidQuantity(value) {
    return (
      Number.isInteger(Number(value)) &&
      Number(value) > 0
    );
  }

  // ==========================================
  // SHOPPING CART STORAGE
  // ==========================================

  function readCart() {
    try {
      const stored = localStorage.getItem(CART_KEY);

      if (!stored) return {};

      const value = JSON.parse(stored);

      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        return {};
      }

      const cleanCart = {};

      Object.entries(value).forEach(
        ([id, quantity]) => {
          const amount = Number(quantity);

          if (
            id &&
            Number.isSafeInteger(amount) &&
            amount > 0
          ) {
            cleanCart[String(id)] = amount;
          }
        }
      );

      return cleanCart;

    } catch (error) {
      console.error(
        "GLOBAL MARKET: Could not read cart.",
        error
      );

      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(
        CART_KEY,
        JSON.stringify(cart)
      );

      return true;

    } catch (error) {
      console.error(
        "GLOBAL MARKET: Cart storage error.",
        error
      );

      showMessage(
        "Your cart could not be saved on this device.",
        "error"
      );

      return false;
    }
  }

  function clearCart() {
    cart = {};
    cartRevision++;

    try {
      localStorage.removeItem(CART_KEY);
    } catch (error) {
      console.error(
        "GLOBAL MARKET: Could not clear cart.",
        error
      );
    }

    renderCart();
  }

  // ==========================================
  // DYNAMIC PAGE STYLES
  // ==========================================

  function header(title = "GLOBAL MARKET") {
    return `
      <header class="gm-header">
        <h1>${escapeHTML(title)}</h1>
        <p>Smart Global Marketplace</p>
      </header>
    `;
  }

  function pageStyles() {
    if (
      document.getElementById("gm-dynamic-styles")
    ) {
      return;
    }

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
        grid-template-columns:
          repeat(auto-fit,minmax(210px,1fr));
        gap:14px;
      }

      .gm-card {
        border:1px solid #e1e8e4;
        border-radius:10px;
        padding:12px;
        background:white;
        min-width:0;
      }

      .gm-card img {
        width:100%;
        height:160px;
        object-fit:cover;
        border-radius:8px;
        background:#f2f5f3;
      }

      .gm-card h3 {
        margin:10px 0 6px;
        overflow-wrap:anywhere;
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
        align-items:center;
        flex-wrap:wrap;
        border-bottom:1px solid #e2e8f0;
        padding:10px 0;
      }

      .gm-unavailable {
        color:#b91c1c;
        font-size:13px;
        font-weight:bold;
      }

      .gm-cart-count {
        display:inline-block;
        min-width:22px;
        text-align:center;
        background:#e0f2fe;
        color:#147d62;
        border-radius:20px;
        padding:3px 7px;
        font-weight:bold;
      }

      .gm-card button {
        margin-top:8px;
      }

      @media(max-width:600px) {
        #global-market-app {
          padding:10px;
        }

        .gm-header h1 {
          font-size:22px;
        }

        .gm-cart-line {
          align-items:flex-start;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // ==========================================
  // AUTHENTICATION SCREENS
  // ==========================================

  function authScreen() {
    app.innerHTML = `
      ${header()}

      <section class="gm-panel gm-form">
        <h2>Sign in</h2>

        <form
          id="gm-login-form"
          data-form="login"
        >
          <label>Email</label>

          <input
            type="email"
            name="email"
            required
            autocomplete="email"
          >

          <label>Password</label>

          <input
            type="password"
            name="password"
            required
            autocomplete="current-password"
          >

          <button type="submit">
            Sign In
          </button>
        </form>

        <hr>

        <h2>Create an account</h2>

        <form
          id="gm-register-form"
          data-form="register"
        >
          <label>Full name</label>

          <input
            name="full_name"
            required
            autocomplete="name"
          >

          <label>Email</label>

          <input
            type="email"
            name="email"
            required
            autocomplete="email"
          >

          <label>Password (minimum 8 characters)</label>

          <input
            type="password"
            name="password"
            minlength="8"
            required
            autocomplete="new-password"
          >

          <button type="submit">
            Register
          </button>
        </form>

        <hr>

        <h3>Forgot password?</h3>

        <form
          id="gm-reset-form"
          data-form="password-reset"
        >
          <input
            type="email"
            name="email"
            placeholder="Your email"
            required
          >

          <button type="submit">
            Send Password Reset Link
          </button>
        </form>
      </section>
    `;
  }

  function recoveryScreen() {
    app.innerHTML = `
      ${header()}

      <section class="gm-panel gm-form">
        <h2>Set a new password</h2>

        <form
          id="gm-recovery-form"
          data-form="recovery"
        >
          <label>New password</label>

          <input
            type="password"
            name="password"
            minlength="8"
            required
            autocomplete="new-password"
          >

          <label>Confirm new password</label>

          <input
            type="password"
            name="confirm_password"
            minlength="8"
            required
            autocomplete="new-password"
          >

          <button type="submit">
            Update Password
          </button>
        </form>
      </section>
    `;
  }

  // ==========================================
  // BUYER DASHBOARD
  // ==========================================

  function buyerScreen() {
    app.innerHTML = `
      ${header("GLOBAL MARKET")}

      <section class="gm-panel">
        <div class="gm-row">
          <div>
            <h2>Welcome to GLOBAL MARKET</h2>

            <p class="gm-muted">
              Discover products from independent sellers
              around the world.
            </p>
          </div>

          <div>
            <button data-action="seller-registration">
              Become a Seller
            </button>

            <button
              type="button"
              class="gm-button secondary"
              data-action="logout"
            >
              Sign Out
            </button>
          </div>
        </div>
      </section>

      <section class="gm-panel">
        <h2>Explore Marketplace</h2>

        <label for="gm-search">
          Search products
        </label>

        <input
          id="gm-search"
          type="search"
          placeholder="Search by product name or description..."
        >

        <label for="gm-category-filter">
          Filter by category
        </label>

        <select id="gm-category-filter">
          <option value="">All Categories</option>
        </select>

        <div
          id="gm-public-products"
          class="gm-grid"
        >
          Loading products...
        </div>
      </section>

      <section
        class="gm-panel"
        id="gm-cart-panel"
      >
        <div class="gm-row">
          <h2>
            Shopping Cart
            <span
              id="gm-cart-count"
              class="gm-cart-count"
            >0</span>
          </h2>
        </div>

        <div id="gm-cart-items"></div>

        <div class="gm-row">
          <strong id="gm-cart-total">
            Total: €0.00
          </strong>

          <button
            type="button"
            data-action="checkout"
          >
            Place Order
          </button>
        </div>
      </section>

      <section class="gm-panel">
        <h2>My Orders</h2>

        <div id="gm-my-orders">
          Loading orders...
        </div>
      </section>
    `;

    attachBuyerSearch();

    renderCart();

    loadMyOrders();

    loadPublicProducts();
  }

  // ==========================================
  // MARKETPLACE SEARCH
  // ==========================================

  function attachBuyerSearch() {
    const search =
      document.getElementById("gm-search");

    const category =
      document.getElementById("gm-category-filter");

    if (search) {
      search.addEventListener(
        "input",
        renderPublicProducts
      );
    }

    if (category) {
      category.addEventListener(
        "change",
        renderPublicProducts
      );
    }
  }

  // ==========================================
  // LOAD PUBLIC PRODUCTS
  // ==========================================

  async function loadPublicProducts() {
    const container =
      document.getElementById("gm-public-products");

    if (!container) return;

    container.textContent = "Loading products...";

    try {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .eq("approval_status", "approved")
        .order("created_at", {
          ascending: false
        });

      if (error) {
        throw error;
      }

      publicProducts = Array.isArray(data)
        ? data
        : [];

      const categorySelect =
        document.getElementById(
          "gm-category-filter"
        );

      if (categorySelect) {
        const previous = categorySelect.value;

        const categories = [
          ...new Set(
            publicProducts
              .map(product => product.category)
              .filter(Boolean)
          )
        ].sort();

        categorySelect.innerHTML =
          '<option value="">All Categories</option>' +
          categories.map(category => `
            <option value="${escapeHTML(category)}">
              ${escapeHTML(category)}
            </option>
          `).join("");

        categorySelect.value =
          categories.includes(previous)
            ? previous
            : "";
      }

      renderPublicProducts();
      renderCart();

    } catch (error) {
      console.error(
        "GLOBAL MARKET public products error:",
        error
      );

      container.textContent =
        "Could not load products: " +
        (error.message || "Please refresh the page.");

      showMessage(
        "Marketplace products could not be loaded.",
        "error"
      );
    }
  }

  // ==========================================
  // RENDER MARKETPLACE
  // ==========================================

  function renderPublicProducts() {
    const container =
      document.getElementById("gm-public-products");

    if (!container) return;

    const search = (
      document.getElementById("gm-search")?.value || ""
    ).trim().toLowerCase();

    const category =
      document.getElementById(
        "gm-category-filter"
      )?.value || "";

    const filtered = publicProducts.filter(
      product => {
        const name = String(
          getProductName(product)
        ).toLowerCase();

        const description = String(
          product.description_en ||
          product.description ||
          ""
        ).toLowerCase();

        const matchesSearch =
          !search ||
          name.includes(search) ||
          description.includes(search);

        const matchesCategory =
          !category ||
          product.category === category;

        return (
          matchesSearch &&
          matchesCategory
        );
      }
    );

    if (!filtered.length) {
      container.innerHTML =
        "<p>No products found.</p>";

      return;
    }

    container.innerHTML = filtered.map(
      product => {
        const image = getProductImage(product);

        const stock = Number(product.stock || 0);

        const validStock =
          Number.isInteger(stock) && stock > 0;

        return `
          <article class="gm-card">

            ${
              image
                ? `
                  <img
                    src="${escapeHTML(image)}"
                    alt="${escapeHTML(getProductName(product))}"
                    loading="lazy"
                  >
                `
                : `
                  <div style="
                    height:160px;
                    background:#f1f5f3;
                    display:grid;
                    place-items:center;
                  ">
                    No image
                  </div>
                `
            }

            <h3>
              ${escapeHTML(getProductName(product))}
            </h3>

            <p>
              ${escapeHTML(
                product.description_en ||
                product.description ||
                ""
              )}
            </p>

            <p class="gm-muted">
              Category:
              ${escapeHTML(product.category || "General")}
            </p>

            <p class="gm-price">
              ${money(getPrice(product))}
            </p>

            <p class="gm-muted">
              Stock: ${stock}
            </p>

            <button
              type="button"
              data-action="add-cart"
              data-id="${escapeHTML(product.id)}"
              ${validStock ? "" : "disabled"}
            >
              Add to Cart
            </button>

          </article>
        `;
      }
    ).join("");
  }

  // ==========================================
  // END OF PART 1
  // PART 2 CONTINUES WITH SHOPPING CART
  // ==========================================
   // ==========================================
  // SHOPPING CART
  // ==========================================

  function getUnavailableCartItems() {
    return Object.entries(cart)
      .filter(([productId, quantity]) => {
        const product = publicProducts.find(
          item => String(item.id) === String(productId)
        );

        if (!product) return true;

        const amount = Number(quantity);
        const stock = Number(product.stock || 0);

        return (
          !Number.isSafeInteger(amount) ||
          amount <= 0 ||
          amount > stock ||
          product.is_active !== true ||
          product.approval_status !== "approved"
        );
      })
      .map(([productId, quantity]) => ({
        productId,
        quantity
      }));
  }

  function getCartItems() {
    return Object.entries(cart)
      .map(([productId, quantity]) => {
        const product = publicProducts.find(
          item => String(item.id) === String(productId)
        );

        if (!product) return null;

        const amount = Number(quantity);
        const stock = Number(product.stock || 0);

        if (
          !Number.isSafeInteger(amount) ||
          amount <= 0 ||
          amount > stock ||
          product.is_active !== true ||
          product.approval_status !== "approved"
        ) {
          return null;
        }

        return {
          product,
          product_id: product.id,
          quantity: amount,
          price_eur: getPrice(product)
        };
      })
      .filter(Boolean);
  }

  function calculateCartTotal() {
    return getCartItems().reduce(
      (total, item) => {
        return total +
          item.price_eur * item.quantity;
      },
      0
    );
  }

  function calculateCartCount() {
    return Object.values(cart).reduce(
      (total, quantity) => {
        const amount = Number(quantity);

        return total + (
          Number.isSafeInteger(amount) && amount > 0
            ? amount
            : 0
        );
      },
      0
    );
  }

  // ==========================================
  // ADD PRODUCT TO CART
  // ==========================================

  function addToCart(productId) {
    if (!productId) {
      showMessage(
        "Invalid product.",
        "error"
      );
      return;
    }

    const product = publicProducts.find(
      item => String(item.id) === String(productId)
    );

    if (!product) {
      showMessage(
        "Product not found. Please refresh the marketplace.",
        "error"
      );

      loadPublicProducts();
      return;
    }

    if (
      product.is_active !== true ||
      product.approval_status !== "approved"
    ) {
      showMessage(
        "This product is not available.",
        "error"
      );
      return;
    }

    const stock = Number(product.stock || 0);

    if (
      !Number.isSafeInteger(stock) ||
      stock <= 0
    ) {
      showMessage(
        "This product is out of stock.",
        "error"
      );
      return;
    }

    const currentQuantity = Number(
      cart[String(productId)] || 0
    );

    if (
      !Number.isSafeInteger(currentQuantity) ||
      currentQuantity < 0
    ) {
      delete cart[String(productId)];
    }

    const safeCurrentQuantity = Number(
      cart[String(productId)] || 0
    );

    if (safeCurrentQuantity >= stock) {
      showMessage(
        "Not enough stock available.",
        "error"
      );
      return;
    }

    cart[String(productId)] =
      safeCurrentQuantity + 1;

    cartRevision++;

    if (!saveCart()) return;

    renderCart();

    showMessage(
      getProductName(product) + " added to cart.",
      "success"
    );

    console.log(
      "GLOBAL MARKET: Product added to cart:",
      productId,
      cart[String(productId)]
    );
  }

  // ==========================================
  // CHANGE CART QUANTITY
  // ==========================================

  function changeCartQuantity(productId, change) {
    const product = publicProducts.find(
      item => String(item.id) === String(productId)
    );

    if (!product) {
      showMessage(
        "Product is no longer available.",
        "error"
      );

      renderCart();
      return;
    }

    const currentQuantity = Number(
      cart[String(productId)] || 0
    );

    const newQuantity =
      currentQuantity + Number(change);

    const stock = Number(product.stock || 0);

    if (!Number.isSafeInteger(newQuantity)) {
      showMessage(
        "Invalid quantity.",
        "error"
      );
      return;
    }

    if (newQuantity <= 0) {
      delete cart[String(productId)];
    } else if (newQuantity > stock) {
      showMessage(
        "Not enough stock available.",
        "error"
      );
      return;
    } else {
      cart[String(productId)] = newQuantity;
    }

    cartRevision++;

    saveCart();
    renderCart();
  }

  // ==========================================
  // REMOVE CART ITEM
  // ==========================================

  function removeFromCart(productId) {
    if (
      !Object.prototype.hasOwnProperty.call(
        cart,
        String(productId)
      )
    ) {
      return;
    }

    delete cart[String(productId)];

    cartRevision++;

    saveCart();
    renderCart();

    showMessage(
      "Product removed from cart.",
      "success"
    );
  }

  // ==========================================
  // RENDER SHOPPING CART
  // ==========================================

  function renderCart() {
    const container =
      document.getElementById("gm-cart-items");

    const totalElement =
      document.getElementById("gm-cart-total");

    const countElement =
      document.getElementById("gm-cart-count");

    if (!container || !totalElement) return;

    const items = getCartItems();
    const unavailable = getUnavailableCartItems();

    if (countElement) {
      countElement.textContent =
        String(calculateCartCount());
    }

    if (!items.length && !unavailable.length) {
      container.innerHTML =
        "<p>Your shopping cart is empty.</p>";

      totalElement.textContent =
        "Total: €0.00";

      return;
    }

    let html = "";

    html += items.map(item => {
      const product = item.product;

      const productId = escapeHTML(product.id);

      return `
        <div class="gm-cart-line">

          <div>
            <strong>
              ${escapeHTML(getProductName(product))}
            </strong>

            <p class="gm-muted">
              ${money(item.price_eur)} each
            </p>

            <p>
              Quantity: ${item.quantity}
            </p>

            <p>
              Subtotal:
              <strong>
                ${money(
                  item.price_eur * item.quantity
                )}
              </strong>
            </p>
          </div>

          <div>
            <button
              type="button"
              data-action="cart-minus"
              data-id="${productId}"
            >
              −
            </button>

            <button
              type="button"
              data-action="cart-plus"
              data-id="${productId}"
            >
              +
            </button>

            <button
              type="button"
              class="gm-button danger"
              data-action="remove-cart"
              data-id="${productId}"
            >
              Remove
            </button>
          </div>

        </div>
      `;
    }).join("");

    html += unavailable.map(item => `
      <div class="gm-cart-line">

        <div>
          <strong>Unavailable product</strong>

          <p class="gm-unavailable">
            This product is no longer available
            or stock has changed.
          </p>

          <p class="gm-muted">
            Saved quantity:
            ${Number(item.quantity)}
          </p>
        </div>

        <button
          type="button"
          class="gm-button danger"
          data-action="remove-cart"
          data-id="${escapeHTML(item.productId)}"
        >
          Remove
        </button>

      </div>
    `).join("");

    container.innerHTML = html;

    totalElement.textContent =
      "Total: " + money(calculateCartTotal());

    if (unavailable.length) {
      container.insertAdjacentHTML(
        "beforeend",
        `
          <p class="gm-unavailable">
            Remove unavailable products before placing your order.
          </p>
        `
      );
    }
  }

  // ==========================================
  // CHECKOUT SCREEN
  // ==========================================

  function checkout() {
    if (!currentUser) {
      showMessage(
        "Please sign in before placing an order.",
        "error"
      );
      return;
    }

    const items = getCartItems();
    const unavailable = getUnavailableCartItems();

    if (!items.length) {
      showMessage(
        "Your shopping cart is empty.",
        "error"
      );
      return;
    }

    if (unavailable.length) {
      showMessage(
        "Please remove unavailable products before checkout.",
        "error"
      );
      return;
    }

    const panel =
      document.getElementById("gm-cart-panel");

    if (!panel) return;

    const existingForm =
      document.getElementById("gm-checkout-form");

    if (existingForm) {
      existingForm.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      return;
    }

    const revisionAtCheckout = cartRevision;

    panel.insertAdjacentHTML(
      "beforeend",
      `
        <div
          class="gm-panel"
          id="gm-checkout-section"
        >

          <h3>Delivery Information</h3>

          <form
            id="gm-checkout-form"
            data-form="checkout"
            data-cart-revision="${revisionAtCheckout}"
          >

            <label>Recipient Name</label>

            <input
              name="recipient_name"
              required
              maxlength="150"
              autocomplete="name"
              value="${escapeHTML(
                currentProfile?.full_name || ""
              )}"
            >

            <label>Phone Number</label>

            <input
              name="phone"
              type="tel"
              required
              maxlength="40"
              autocomplete="tel"
            >

            <label>Address Line 1</label>

            <input
              name="address_line1"
              required
              maxlength="200"
              autocomplete="address-line1"
            >

            <label>Address Line 2 (Optional)</label>

            <input
              name="address_line2"
              maxlength="200"
              autocomplete="address-line2"
            >

            <label>City</label>

            <input
              name="city"
              required
              maxlength="100"
              autocomplete="address-level2"
            >

            <label>Postal Code</label>

            <input
              name="postal_code"
              required
              maxlength="30"
              autocomplete="postal-code"
            >

            <label>Country</label>

            <input
              name="country"
              required
              maxlength="100"
              value="Hungary"
              autocomplete="country-name"
            >

            <label>Delivery Notes (Optional)</label>

            <textarea
              name="delivery_notes"
              rows="3"
              maxlength="1000"
            ></textarea>

            <p>
              <strong>
                Order Total:
                ${money(calculateCartTotal())}
              </strong>
            </p>

            <button type="submit">
              Confirm and Place Order
            </button>

            <button
              type="button"
              class="gm-button secondary"
              data-action="cancel-checkout"
            >
              Cancel
            </button>

          </form>
        </div>
      `
    );

    document.getElementById(
      "gm-checkout-section"
    )?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  // ==========================================
  // SUBMIT ORDER
  // ==========================================

  async function submitCheckout(form) {
    if (checkoutInProgress) return;

    if (!currentUser) {
      showMessage(
        "Please sign in before placing an order.",
        "error"
      );
      return;
    }

    const userIdAtCheckout = currentUser.id;

    const revisionAtCheckout = Number(
      form.dataset.cartRevision
    );

    if (revisionAtCheckout !== cartRevision) {
      showMessage(
        "Your cart has changed. Please review checkout again.",
        "error"
      );

      cancelCheckout();
      return;
    }

    const items = getCartItems();
    const unavailable = getUnavailableCartItems();

    if (!items.length || unavailable.length) {
      showMessage(
        "Your cart contains empty or unavailable products.",
        "error"
      );

      return;
    }

    const formData = new FormData(form);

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

    if (
      requiredFields.some(value => !value)
    ) {
      showMessage(
        "Please complete all required delivery fields.",
        "error"
      );

      return;
    }

    if (
      !Number.isFinite(
        items.reduce(
          (sum, item) =>
            sum +
            item.price_eur * item.quantity,
          0
        )
      )
    ) {
      showMessage(
        "Invalid order total.",
        "error"
      );

      return;
    }

    const orderItems = items.map(item => ({
      product_id: item.product_id,
      quantity: item.quantity
    }));

    const submitButton = form.querySelector(
      'button[type="submit"]'
    );

    checkoutInProgress = true;

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Processing...";
    }

    try {
      // Recheck authentication before sending the order.

      const {
        data: authData,
        error: authError
      } = await supabase.auth.getUser();

      if (
        authError ||
        !authData.user ||
        authData.user.id !== userIdAtCheckout
      ) {
        throw new Error(
          "Your session has changed. Please sign in again."
        );
      }

      // The database function validates the final prices
      // and stock. Never trust browser-calculated totals.

      const { data, error } = await supabase.rpc(
        "gm_create_order",
        {
          p_items: orderItems,
          p_delivery: delivery
        }
      );

      if (error) {
        console.error(
          "GLOBAL MARKET checkout error:",
          error
        );

        showMessage(
          "Order could not be placed: " +
          error.message,
          "error"
        );

        return;
      }

      // Do not clear the cart if the user changed it
      // while the request was processing.

      if (
        currentUser?.id === userIdAtCheckout &&
        cartRevision === revisionAtCheckout
      ) {
        clearCart();
      }

      document.getElementById(
        "gm-checkout-section"
      )?.remove();

      showMessage(
        "Your order has been placed successfully.",
        "success"
      );

      console.log(
        "GLOBAL MARKET order created:",
        data
      );

      await loadMyOrders();
      await loadPublicProducts();

    } catch (error) {
      console.error(
        "GLOBAL MARKET checkout exception:",
        error
      );

      showMessage(
        error.message ||
        "An unexpected checkout error occurred.",
        "error"
      );

    } finally {
      checkoutInProgress = false;

      if (
        submitButton &&
        submitButton.isConnected
      ) {
        submitButton.disabled = false;

        submitButton.textContent =
          "Confirm and Place Order";
      }
    }
  }

  function cancelCheckout() {
    document.getElementById(
      "gm-checkout-section"
    )?.remove();
  }

  // ==========================================
  // BUYER ORDER HISTORY
  // ==========================================

  async function loadMyOrders() {
    const container =
      document.getElementById("gm-my-orders");

    if (!container || !currentUser) return;

    container.textContent = "Loading orders...";

    const { data: orders, error } = await supabase
      .from("orders")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", {
        ascending: false
      });

    if (error) {
      console.error(
        "GLOBAL MARKET orders error:",
        error
      );

      container.textContent =
        "Could not load orders: " + error.message;

      return;
    }

    if (!orders || !orders.length) {
      container.innerHTML =
        "<p>You have not placed any orders yet.</p>";

      return;
    }

    const orderIds = orders.map(
      order => order.id
    );

    const {
      data: orderItems,
      error: itemsError
    } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds);

    if (itemsError) {
      container.textContent =
        "Could not load order items: " +
        itemsError.message;

      return;
    }

    const allItems = orderItems || [];

    const productIds = [
      ...new Set(
        allItems
          .map(item => item.product_id)
          .filter(Boolean)
      )
    ];

    const productNames = {};

    if (productIds.length) {
      const {
        data: products,
        error: productsError
      } = await supabase
        .from("products")
        .select("id,name,name_en")
        .in("id", productIds);

      if (!productsError && products) {
        products.forEach(product => {
          productNames[String(product.id)] =
            product.name_en ||
            product.name ||
            "Product";
        });
      }
    }

    container.innerHTML = orders.map(order => {
      const items = allItems.filter(
        item =>
          String(item.order_id) === String(order.id)
      );

      const itemRows = items.map(item => `
        <li>
          ${escapeHTML(
            productNames[String(item.product_id)] ||
            "Product"
          )}
          × ${Number(item.quantity || 0)}
          — ${money(item.price_eur)}
        </li>
      `).join("");

      return `
        <article class="gm-card">

          <div class="gm-row">
            <strong>
              Order #${escapeHTML(
                String(order.id).slice(0, 8)
              )}
            </strong>

            <span class="gm-status">
              ${escapeHTML(
                order.status || "pending"
              )}
            </span>
          </div>

          <p class="gm-muted">
            Date:
            ${escapeHTML(
              formatDate(order.created_at)
            )}
          </p>

          <p>
            <strong>
              Total: ${money(order.total)}
            </strong>
          </p>

          <h4>Items</h4>

          <ul>
            ${itemRows || "<li>Order items unavailable</li>"}
          </ul>

          <h4>Delivery Address</h4>

          <p>
            ${escapeHTML(order.recipient_name || "")}<br>
            ${escapeHTML(order.address_line1 || "")}<br>
            ${escapeHTML(order.address_line2 || "")}<br>
            ${escapeHTML(order.city || "")}
            ${escapeHTML(order.postal_code || "")}<br>
            ${escapeHTML(order.country || "")}
          </p>

          ${
            order.phone
              ? `
                <p>
                  Phone:
                  ${escapeHTML(order.phone)}
                </p>
              `
              : ""
          }

          ${
            order.delivery_notes
              ? `
                <p>
                  Delivery Notes:
                  ${escapeHTML(order.delivery_notes)}
                </p>
              `
              : ""
          }

        </article>
      `;
    }).join("");
  }

  // ==========================================
  // SELLER REGISTRATION
  // ==========================================

  function sellerRegistrationScreen() {
    app.innerHTML = `
      ${header("Become a Seller")}

      <section class="gm-panel gm-form">

        <h2>Create Your Seller Account</h2>

        <form
          id="gm-seller-registration-form"
          data-form="seller-registration"
        >

          <label>Store Name</label>
          <input
            name="store_name"
            required
            maxlength="150"
          >

          <label>Country</label>
          <input
            name="country"
            required
            maxlength="100"
          >

          <label>Store Description</label>

          <textarea
            name="description"
            rows="4"
            required
            maxlength="2000"
          ></textarea>

          <button type="submit">
            Submit Seller Application
          </button>

          <button
            type="button"
            class="gm-button secondary"
            data-action="back-dashboard"
          >
            Back
          </button>

        </form>
      </section>
    `;
  }

  async function submitSellerRegistration(form) {
    if (!currentUser) {
      showMessage(
        "Please sign in first.",
        "error"
      );
      return;
    }

    const formData = new FormData(form);

    const storeName = String(
      formData.get("store_name") || ""
    ).trim();

    const country = String(
      formData.get("country") || ""
    ).trim();

    const description = String(
      formData.get("description") || ""
    ).trim();

    if (
      !storeName ||
      !country ||
      !description
    ) {
      showMessage(
        "Please complete all fields.",
        "error"
      );
      return;
    }

    const {
      data: existingSeller,
      error: checkError
    } = await supabase
      .from("sellers")
      .select("id")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (checkError) {
      showMessage(
        checkError.message,
        "error"
      );
      return;
    }

    if (existingSeller) {
      showMessage(
        "A seller account already exists.",
        "error"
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
        is_approved: false,
        subscription_status: "pending"
      });

    if (error) {
      showMessage(
        "Registration failed: " + error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Seller application submitted successfully.",
      "success"
    );

    await loadSellerDashboard();
  }

  // ==========================================
  // SELLER DASHBOARD
  // ==========================================

  async function loadSellerDashboard() {
    if (!currentUser) {
      showMessage(
        "Please sign in first.",
        "error"
      );

      authScreen();
      return;
    }

    const { data: seller, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) {
      showMessage(
        error.message,
        "error"
      );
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
    const active =
      subscriptionIsActive(currentSeller);

    app.innerHTML = `
      ${header("Seller Dashboard")}

      <section class="gm-panel">

        <div class="gm-row">

          <div>
            <h2>
              ${escapeHTML(
                currentSeller.store_name
              )}
            </h2>

            <p>
              ${escapeHTML(
                currentSeller.country || ""
              )}
            </p>
          </div>

          <button
            type="button"
            data-action="logout"
            class="gm-button secondary"
          >
            Sign Out
          </button>

        </div>

        <p>
          Approval:
          <strong>
            ${currentSeller.is_approved
              ? "Approved"
              : "Pending"}
          </strong>
        </p>

        <p>
          Subscription:
          <strong>
            ${escapeHTML(
              currentSeller.subscription_status ||
              "pending"
            )}
          </strong>
        </p>

        <p>Monthly Subscription: €10.00</p>

        <p>Commission: 3%</p>

        <p>
          Expiration:
          ${escapeHTML(
            formatDate(
              currentSeller.subscription_expires_at
            )
          )}
        </p>

        ${
          active
            ? `
              <p class="gm-price">
                Your seller account is active.
              </p>
            `
            : `
              <p class="gm-muted">
                Your seller account is awaiting approval
                or an active subscription.
              </p>
            `
        }

      </section>

      <section class="gm-panel">

        <h2>Add Product</h2>

        <form
          id="gm-add-product-form"
          data-form="add-product"
        >

          <label>Product Name</label>

          <input
            name="name"
            required
            maxlength="200"
          >

          <label>Description</label>

          <textarea
            name="description"
            rows="3"
            maxlength="3000"
          ></textarea>

          <label>Price (EUR)</label>

          <input
            name="price_eur"
            type="number"
            min="0.01"
            step="0.01"
            required
          >

          <label>Stock</label>

          <input
            name="stock"
            type="number"
            min="0"
            step="1"
            required
          >

          <label>Category</label>

          <input
            name="category"
            required
            maxlength="100"
          >

          <label>Image URL</label>

          <input
            name="image_url"
            type="url"
            placeholder="https://..."
          >

          <button
            type="submit"
            ${active ? "" : "disabled"}
          >
            Add Product
          </button>

        </form>

      </section>

      <section class="gm-panel">

        <h2>My Products</h2>

        <div id="gm-seller-products">
          Loading products...
        </div>

      </section>
    `;

    loadSellerProducts();
  }

  // ==========================================
  // LOAD SELLER PRODUCTS
  // ==========================================

  async function loadSellerProducts() {
    const container =
      document.getElementById("gm-seller-products");

    if (!container || !currentSeller) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("seller_id", currentSeller.id)
      .order("created_at", {
        ascending: false
      });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML =
        "<p>You have not added any products.</p>";

      return;
    }

    const canManageProducts =
      subscriptionIsActive(currentSeller);

    container.innerHTML = data.map(product => `
      <article class="gm-card">

        <h3>
          ${escapeHTML(getProductName(product))}
        </h3>

        <p>
          ${money(getPrice(product))}
        </p>

        <p>
          Stock: ${Number(product.stock || 0)}
        </p>

        <p>
          Status:
          ${escapeHTML(
            product.approval_status || "pending"
          )}
        </p>

        <button
          type="button"
          data-action="edit-product"
          data-id="${escapeHTML(product.id)}"
          ${canManageProducts ? "" : "disabled"}
        >
          Edit
        </button>

        <button
          type="button"
          class="gm-button danger"
          data-action="delete-product"
          data-id="${escapeHTML(product.id)}"
          ${canManageProducts ? "" : "disabled"}
        >
          Delete
        </button>

      </article>
    `).join("");
  }

  // ==========================================
  // ADD SELLER PRODUCT
  // ==========================================

  async function addSellerProduct(form) {
    if (!subscriptionIsActive(currentSeller)) {
      showMessage(
        "Your seller subscription is not active.",
        "error"
      );
      return;
    }

    const formData = new FormData(form);

    const name = String(
      formData.get("name") || ""
    ).trim();

    const description = String(
      formData.get("description") || ""
    ).trim();

    const price = Number(
      formData.get("price_eur")
    );

    const stock = Number(
      formData.get("stock")
    );

    const category = String(
      formData.get("category") || ""
    ).trim();

    const imageUrl = String(
      formData.get("image_url") || ""
    ).trim();

    if (
      !name ||
      !category ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isSafeInteger(stock) ||
      stock < 0
    ) {
      showMessage(
        "Please enter valid product information.",
        "error"
      );
      return;
    }

    if (
      imageUrl &&
      !/^https?:\/\//i.test(imageUrl)
    ) {
      showMessage(
        "Image URL must start with http:// or https://.",
        "error"
      );
      return;
    }

    const product = {
      seller_id: currentSeller.id,
      name,
      name_en: name,
      description,
      description_en: description,
      price_eur: price,
      stock,
      category,
      image_url: imageUrl || null,
      weight_kg: 0.5
    };

    const { error } = await supabase
      .from("products")
      .insert(product);

    if (error) {
      showMessage(
        "Product could not be added: " +
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Product submitted for admin approval.",
      "success"
    );

    form.reset();

    await loadSellerProducts();
  }

  // ==========================================
  // DELETE SELLER PRODUCT
  // ==========================================

  async function deleteSellerProduct(productId) {
    if (!subscriptionIsActive(currentSeller)) {
      showMessage(
        "Your seller subscription is not active.",
        "error"
      );

      return;
    }

    if (!window.confirm(
      "Are you sure you want to delete this product?"
    )) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .eq("seller_id", currentSeller.id);

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Product deleted.",
      "success"
    );

    await loadSellerProducts();
  }

  // ==========================================
  // EDIT SELLER PRODUCT
  // ==========================================

  async function editSellerProduct(productId) {
    if (!subscriptionIsActive(currentSeller)) {
      showMessage(
        "Your seller subscription is not active.",
        "error"
      );

      return;
    }

    const { data: product, error } = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("seller_id", currentSeller.id)
      .single();

    if (error || !product) {
      showMessage(
        "Product could not be loaded.",
        "error"
      );

      return;
    }

    const newName = window.prompt(
      "Product name:",
      product.name || ""
    );

    if (newName === null) return;

    const newPrice = window.prompt(
      "Price in EUR:",
      String(getPrice(product))
    );

    if (newPrice === null) return;

    const newStock = window.prompt(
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
      !Number.isSafeInteger(stock) ||
      stock < 0
    ) {
      showMessage(
        "Invalid product information.",
        "error"
      );

      return;
    }

    const { error: updateError } = await supabase
      .from("products")
      .update({
        name: newName.trim(),
        name_en: newName.trim(),
        price_eur: price,
        stock
      })
      .eq("id", productId)
      .eq("seller_id", currentSeller.id);

    if (updateError) {
      showMessage(
        updateError.message,
        "error"
      );

      return;
    }

    showMessage(
      "Product updated.",
      "success"
    );

    await loadSellerProducts();
  }

  // ==========================================
  // END OF PART 2
  // PART 3 CONTINUES WITH ADMIN AND AUTH
  // ==========================================
   // ==========================================
  // ADMIN DASHBOARD
  // ==========================================

  async function adminScreen() {
    app.innerHTML = `
      ${header("Admin Dashboard")}

      <section class="gm-panel">

        <div class="gm-row">
          <h2>Administration</h2>

          <button
            type="button"
            data-action="logout"
            class="gm-button secondary"
          >
            Sign Out
          </button>
        </div>

        <button
          type="button"
          data-action="admin-orders"
        >
          Orders
        </button>

        <button
          type="button"
          data-action="admin-sellers"
        >
          Sellers
        </button>

        <button
          type="button"
          data-action="admin-products"
        >
          Products
        </button>

      </section>

      <section
        class="gm-panel"
        id="gm-admin-content"
      >
        Select an administration section.
      </section>
    `;
  }

  // ==========================================
  // ADMIN ORDERS
  // ==========================================

  async function loadAdminOrders() {
    const container =
      document.getElementById("gm-admin-content");

    if (!container) return;

    container.textContent = "Loading orders...";

    const { data: orders, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", {
        ascending: false
      });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!orders || !orders.length) {
      container.innerHTML =
        "<p>No orders found.</p>";

      return;
    }

    const statuses = [
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered"
    ];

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
              const canCancel = [
                "pending",
                "confirmed",
                "processing"
              ].includes(order.status);

              return `
                <tr>

                  <td>
                    ${escapeHTML(
                      String(order.id).slice(0, 8)
                    )}
                  </td>

                  <td>
                    ${escapeHTML(
                      order.recipient_name || ""
                    )}
                    <br>
                    ${escapeHTML(
                      order.phone || ""
                    )}
                    <br>
                    ${escapeHTML(
                      order.address_line1 || ""
                    )}
                    <br>
                    ${escapeHTML(
                      order.city || ""
                    )}
                  </td>

                  <td>
                    ${money(order.total)}
                  </td>

                  <td>

                    ${
                      order.status === "cancelled"
                        ? `
                          <strong>Cancelled</strong>
                        `
                        : `
                          <select
                            id="gm-order-status-${escapeHTML(order.id)}"
                          >

                            ${statuses.map(status => `
                              <option
                                value="${status}"
                                ${
                                  status === order.status
                                    ? "selected"
                                    : ""
                                }
                              >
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
                          <button
                            type="button"
                            data-action="update-order"
                            data-id="${escapeHTML(order.id)}"
                          >
                            Save
                          </button>
                        `
                        : ""
                    }

                    ${
                      canCancel
                        ? `
                          <button
                            type="button"
                            class="gm-button danger"
                            data-action="cancel-order"
                            data-id="${escapeHTML(order.id)}"
                          >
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

  // ==========================================
  // UPDATE ORDER STATUS
  // ==========================================

  async function updateOrderStatus(orderId) {
    const select = document.getElementById(
      "gm-order-status-" + orderId
    );

    if (!select) return;

    const allowedStatuses = [
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered"
    ];

    if (!allowedStatuses.includes(select.value)) {
      showMessage(
        "Invalid order status.",
        "error"
      );

      return;
    }

    const { error } = await supabase
      .from("orders")
      .update({
        status: select.value
      })
      .eq("id", orderId)
      .neq("status", "cancelled");

    if (error) {
      showMessage(
        "Could not update order: " +
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Order status updated.",
      "success"
    );

    await loadAdminOrders();
  }

  // ==========================================
  // ADMIN ONLY ORDER CANCELLATION
  // ==========================================

  async function cancelOrder(orderId) {
    if (!window.confirm(
      "Are you sure you want to cancel this order? Inventory will be restored."
    )) {
      return;
    }

    const { error } = await supabase.rpc(
      "gm_admin_cancel_order_v1",
      {
        p_order_id: orderId
      }
    );

    if (error) {
      showMessage(
        "Order cancellation failed: " +
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Order cancelled successfully.",
      "success"
    );

    await loadAdminOrders();
  }

  // ==========================================
  // ADMIN SELLERS
  // ==========================================

  async function loadAdminSellers() {
    const container =
      document.getElementById("gm-admin-content");

    if (!container) return;

    container.textContent = "Loading sellers...";

    const { data, error } = await supabase
      .from("sellers")
      .select("*")
      .order("created_at", {
        ascending: false
      });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML =
        "<p>No sellers found.</p>";

      return;
    }

    container.innerHTML = `
      <h2>Manage Sellers</h2>

      ${data.map(seller => `
        <article class="gm-card">

          <h3>
            ${escapeHTML(
              seller.store_name || "Unnamed Store"
            )}
          </h3>

          <p>
            Country:
            ${escapeHTML(seller.country || "")}
          </p>

          <p>
            Approval:
            ${seller.is_approved
              ? "Approved"
              : "Pending"}
          </p>

          <p>
            Subscription:
            ${escapeHTML(
              seller.subscription_status || "pending"
            )}
          </p>

          <p>
            Expiration:
            ${escapeHTML(
              formatDate(
                seller.subscription_expires_at
              )
            )}
          </p>

          <button
            type="button"
            data-action="seller-approve"
            data-id="${escapeHTML(seller.id)}"
            data-value="${
              seller.is_approved
                ? "false"
                : "true"
            }"
          >
            ${
              seller.is_approved
                ? "Reject Seller"
                : "Approve Seller"
            }
          </button>

          <button
            type="button"
            data-action="seller-activate"
            data-id="${escapeHTML(seller.id)}"
          >
            Activate Subscription
          </button>

          <button
            type="button"
            class="gm-button danger"
            data-action="seller-suspend"
            data-id="${escapeHTML(seller.id)}"
          >
            Suspend Subscription
          </button>

        </article>
      `).join("")}
    `;
  }

  async function setSellerApproval(
    sellerId,
    approved
  ) {
    const { error } = await supabase.rpc(
      "gm_admin_set_seller_approval",
      {
        p_seller_id: sellerId,
        p_approved: approved
      }
    );

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Seller approval updated.",
      "success"
    );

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
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Seller subscription activated.",
      "success"
    );

    await loadAdminSellers();
  }

  async function suspendSeller(sellerId) {
    if (!window.confirm(
      "Suspend this seller subscription?"
    )) {
      return;
    }

    const { error } = await supabase.rpc(
      "gm_admin_suspend_seller_subscription",
      {
        p_seller_id: sellerId
      }
    );

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Seller subscription suspended.",
      "success"
    );

    await loadAdminSellers();
  }

  // ==========================================
  // ADMIN PRODUCTS
  // ==========================================

  async function loadAdminProducts() {
    const container =
      document.getElementById("gm-admin-content");

    if (!container) return;

    container.textContent = "Loading products...";

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", {
        ascending: false
      });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML =
        "<p>No products found.</p>";

      return;
    }

    container.innerHTML = `
      <h2>Manage Products</h2>

      ${data.map(product => `
        <article class="gm-card">

          <h3>
            ${escapeHTML(getProductName(product))}
          </h3>

          <p>
            ${money(getPrice(product))}
          </p>

          <p>
            Approval:
            ${escapeHTML(
              product.approval_status || "pending"
            )}
          </p>

          <p>
            Active:
            ${product.is_active ? "Yes" : "No"}
          </p>

          ${
            product.approval_status !== "approved"
              ? `
                <button
                  type="button"
                  data-action="product-approve"
                  data-id="${escapeHTML(product.id)}"
                >
                  Approve Product
                </button>
              `
              : ""
          }

          <button
            type="button"
            class="gm-button danger"
            data-action="admin-delete-product"
            data-id="${escapeHTML(product.id)}"
          >
            Delete Product
          </button>

        </article>
      `).join("")}
    `;
  }

  // ==========================================
  // ADMIN PRODUCT APPROVAL
  // ==========================================

  async function approveProduct(productId) {
    const { error } = await supabase.rpc(
      "gm_admin_set_product_approval",
      {
        p_product_id: productId,
        p_status: "approved"
      }
    );

    if (error) {
      showMessage(
        "Product approval failed: " +
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Product approved successfully.",
      "success"
    );

    await loadAdminProducts();
    await loadPublicProducts();
  }

  // ==========================================
  // ADMIN PRODUCT DELETE
  // ==========================================

  async function deleteAdminProduct(productId) {
    if (!window.confirm(
      "Are you sure you want to delete this product? This action cannot be undone."
    )) {
      return;
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId);

    if (error) {
      showMessage(
        "Product could not be deleted: " +
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Product deleted successfully.",
      "success"
    );

    await loadAdminProducts();
    await loadPublicProducts();
  }

  // ==========================================
  // PROFILE AND AUTHENTICATION
  // ==========================================

  async function loadOrCreateProfile(user) {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (profile) {
      currentProfile = profile;
      return profile;
    }

    const fullName =
      user.user_metadata?.full_name || "";

    // IMPORTANT:
    // Never assign admin role from browser code.
    // Database default role must remain buyer.

    const { data: newProfile, error: insertError } =
      await supabase
        .from("profiles")
        .insert({
          id: user.id,
          full_name: fullName
        })
        .select()
        .single();

    if (insertError) {
      throw insertError;
    }

    currentProfile = newProfile;

    return newProfile;
  }

  // ==========================================
  // LOAD USER DASHBOARD
  // ==========================================

  async function loadDashboard() {
    if (!currentUser) {
      currentProfile = null;
      currentSeller = null;

      authScreen();
      return;
    }

    try {
      const profile =
        await loadOrCreateProfile(currentUser);

      if (profile.role === "admin") {
        currentSeller = null;

        await adminScreen();
        await loadAdminOrders();

        return;
      }

      const {
        data: seller,
        error: sellerError
      } = await supabase
        .from("sellers")
        .select("*")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (sellerError) {
        throw sellerError;
      }

      if (seller) {
        currentSeller = seller;

        sellerScreen();

        return;
      }

      currentSeller = null;

      buyerScreen();

    } catch (error) {
      console.error(
        "Dashboard error:",
        error
      );

      showMessage(
        error.message ||
        "Could not load dashboard.",
        "error"
      );
    }
  }

  // ==========================================
  // SIGN IN
  // ==========================================

  async function signIn(form) {
    const formData = new FormData(form);

    const email = String(
      formData.get("email") || ""
    ).trim();

    const password = String(
      formData.get("password") || ""
    );

    const {
      data,
      error
    } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    currentUser = data.user;

    await loadDashboard();
  }

  // ==========================================
  // REGISTER ACCOUNT
  // ==========================================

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

    if (!fullName) {
      showMessage(
        "Please enter your full name.",
        "error"
      );

      return;
    }

    if (password.length < 8) {
      showMessage(
        "Password must contain at least 8 characters.",
        "error"
      );

      return;
    }

    const {
      data,
      error
    } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName
        }
      }
    });

    if (error) {
      showMessage(
        error.message,
        "error"
      );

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

  // ==========================================
  // PASSWORD RESET
  // ==========================================

  async function sendPasswordReset(form) {
    const formData = new FormData(form);

    const email = String(
      formData.get("email") || ""
    ).trim();

    const { error } =
      await supabase.auth.resetPasswordForEmail(
        email,
        {
          redirectTo:
            window.location.origin + "/"
        }
      );

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Password reset email sent.",
      "success"
    );
  }

  // ==========================================
  // UPDATE RECOVERED PASSWORD
  // ==========================================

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
      showMessage(
        "Passwords do not match.",
        "error"
      );

      return;
    }

    const { error } = await supabase.auth.updateUser({
      password
    });

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    showMessage(
      "Password updated successfully.",
      "success"
    );

    window.history.replaceState(
      {},
      document.title,
      window.location.pathname
    );

    const { data } =
      await supabase.auth.getUser();

    currentUser = data.user;

    await loadDashboard();
  }

  // ==========================================
  // SIGN OUT
  // ==========================================

  async function signOut() {
    const { error } =
      await supabase.auth.signOut();

    if (error) {
      showMessage(
        error.message,
        "error"
      );

      return;
    }

    currentUser = null;
    currentProfile = null;
    currentSeller = null;

    publicProducts = [];

    clearCart();

    authScreen();
  }

  // ==========================================
  // CENTRAL ACTION HANDLER
  // ==========================================

  async function handleAction(button) {
    const action = button.dataset.action;
    const id = button.dataset.id;

    switch (action) {

      case "add-cart":
        addToCart(id);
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

      case "cancel-checkout":
        cancelCheckout();
        break;

      case "logout":
        await signOut();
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

      case "admin-orders":
        await loadAdminOrders();
        break;

      case "admin-sellers":
        await loadAdminSellers();
        break;

      case "admin-products":
        await loadAdminProducts();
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

      default:
        console.warn(
          "GLOBAL MARKET: Unknown action:",
          action
        );
    }
  }

  // ==========================================
  // FORM EVENT HANDLER
  // ==========================================

  app.addEventListener(
    "submit",
    async event => {
      const form = event.target;

      if (
        !(form instanceof HTMLFormElement) ||
        !form.matches("form[data-form]")
      ) {
        return;
      }

      event.preventDefault();

      if (!form.reportValidity()) {
        return;
      }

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

          default:
            console.warn(
              "Unknown form:",
              formType
            );
        }

      } catch (error) {
        console.error(
          "GLOBAL MARKET form error:",
          error
        );

        showMessage(
          error.message ||
          "An unexpected error occurred.",
          "error"
        );
      }
    }
  );

  // ==========================================
  // CLICK EVENT HANDLER
  // ==========================================

  app.addEventListener(
    "click",
    async event => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const button = target.closest(
        "button[data-action]"
      );

      if (!button || !app.contains(button)) {
        return;
      }

      if (button.disabled) {
        return;
      }

      event.preventDefault();

      try {
        await handleAction(button);

      } catch (error) {
        console.error(
          "GLOBAL MARKET action error:",
          error
        );

        showMessage(
          error.message ||
          "An unexpected action error occurred.",
          "error"
        );
      }
    }
  );

  // ==========================================
  // AUTH STATE LISTENER
  // ==========================================

  supabase.auth.onAuthStateChange(
    (event, session) => {
      if (event === "SIGNED_OUT") {
        currentUser = null;
        currentProfile = null;
        currentSeller = null;

        publicProducts = [];

        clearCart();

        authScreen();
      }
    }
  );

  // ==========================================
  // APPLICATION STARTUP
  // ==========================================

  async function startGlobalMarket() {
    pageStyles();

    const urlParams =
      new URLSearchParams(
        window.location.search
      );

    const isRecovery =
      urlParams.get("type") === "recovery";

    if (isRecovery) {
      recoveryScreen();
      return;
    }

    const {
      data,
      error
    } = await supabase.auth.getSession();

    if (error) {
      console.error(
        "GLOBAL MARKET session error:",
        error
      );

      authScreen();
      return;
    }

    currentUser =
      data.session?.user || null;

    await loadDashboard();
  }

  // ==========================================
  // START APPLICATION
  // ==========================================

  startGlobalMarket().catch(error => {
    console.error(
      "GLOBAL MARKET startup error:",
      error
    );

    app.innerHTML = `
      <section class="gm-panel">

        <h2>Application Error</h2>

        <p>
          ${escapeHTML(
            error.message ||
            "Could not start application."
          )}
        </p>

        <button
          type="button"
          onclick="window.location.reload()"
        >
          Refresh Page
        </button>

      </section>
    `;
  });

})();
