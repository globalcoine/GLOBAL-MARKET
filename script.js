
(() => {
  "use strict";

  const supabase = window.supabaseClient;
  const app = document.getElementById("global-market-app");

  if (!supabase || !app) {
    console.error("GLOBAL MARKET: Supabase connection or app container missing.");
    return;
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  let currentUser = null;
  let currentProfile = null;
  let currentSeller = null;
  let publicProductsCache = [];

  const CART_STORAGE_KEY = "global_market_cart";
  let cart = {};

  try {
    const savedCart = localStorage.getItem(CART_STORAGE_KEY);
    cart = savedCart ? JSON.parse(savedCart) : {};
    if (!cart || typeof cart !== "object" || Array.isArray(cart)) cart = {};
  } catch {
    cart = {};
  }

  let recoveryMode =
    window.location.hash.includes("type=recovery") ||
    new URLSearchParams(window.location.search).get("type") === "recovery";

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function showMessage(message, isError = false) {
    let box = document.getElementById("gm-message");

    if (!box) {
      box = document.createElement("div");
      box.id = "gm-message";
      app.prepend(box);
    }

    box.textContent = message;
    box.style.padding = "12px";
    box.style.margin = "12px 0";
    box.style.borderRadius = "8px";
    box.style.background = isError ? "#fdecec" : "#e8f5ef";
    box.style.color = isError ? "#b00020" : "#18753c";
  }

  function validHttpUrl(value) {
    if (!value) return null;

    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  function formatDate(value) {
    if (!value) return "Not set";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Unknown";

    return date.toLocaleDateString("en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }

  function subscriptionIsActive(seller) {
    if (!seller || seller.is_approved !== true) return false;
    if (seller.subscription_status !== "active") return false;
    if (!seller.subscription_expires_at) return false;

    return new Date(seller.subscription_expires_at).getTime() > Date.now();
  }

  function requireValue(value, message) {
    if (!value || !String(value).trim()) {
      showMessage(message, true);
      return false;
    }
    return true;
  }

  // --------------------------------------------------
  // SHOPPING CART
  // --------------------------------------------------

  function saveCart() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (error) {
      console.error("Unable to save cart:", error);
    }
  }

  function getCartItems() {
    return Object.entries(cart)
      .map(([product_id, quantity]) => ({
        product_id,
        quantity: Number(quantity)
      }))
      .filter(item =>
        Number.isInteger(item.quantity) &&
        item.quantity > 0 &&
        item.quantity <= 100
      );
  }

  function getCartCount() {
    return getCartItems().reduce((sum, item) => sum + item.quantity, 0);
  }

  function findPublicProduct(productId) {
    return publicProductsCache.find(product => product.id === productId);
  }

  function getProductPrice(product) {
    return Number(product.price_eur ?? product.price);
  }

  function ensureCartPanel() {
    let panel = document.getElementById("gm-cart-panel");
    const productsContainer = document.getElementById("gm-public-products");

    if (!productsContainer || !productsContainer.parentNode) return null;

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "gm-cart-panel";
      panel.className = "dashboard-card";
      productsContainer.parentNode.insertBefore(panel, productsContainer);
    }

    return panel;
  }

  function renderCart() {
    const panel = ensureCartPanel();
    if (!panel) return;

    const items = getCartItems();

    if (items.length === 0) {
      panel.innerHTML = `
        <h2>Shopping Cart (0)</h2>
        <p>Your cart is empty.</p>
      `;
      return;
    }

    let total = 0;
    let html = "";

    items.forEach(item => {
      const product = findPublicProduct(item.product_id);

      if (!product) {
        html += `
          <div class="gm-cart-item">
            <p>Product unavailable.</p>
            <button type="button" data-cart-action="remove"
              data-product-id="${escapeHTML(item.product_id)}">Remove</button>
          </div>
        `;
        return;
      }

      const price = getProductPrice(product);
      const subtotal = price * item.quantity;
      total += subtotal;

      html += `
        <article class="gm-cart-item dashboard-card">
          <h4>${escapeHTML(product.name_en || product.name)}</h4>
          <p>Price: €${price.toFixed(2)}</p>
          <p>Quantity: ${item.quantity}</p>
          <p>Subtotal: €${subtotal.toFixed(2)}</p>

          <button type="button" data-cart-action="decrease"
            data-product-id="${escapeHTML(product.id)}">−</button>

          <button type="button" data-cart-action="increase"
            data-product-id="${escapeHTML(product.id)}">+</button>

          <button type="button" data-cart-action="remove"
            data-product-id="${escapeHTML(product.id)}">Remove</button>
        </article>
      `;
    });

    panel.innerHTML = `
      <h2>Shopping Cart (${getCartCount()})</h2>
      ${html}
      <h3>Total: €${total.toFixed(2)}</h3>
      <button id="gm-checkout" class="primary" type="button">Place Order</button>
      <button id="gm-clear-cart" type="button">Clear Cart</button>
    `;

    panel.querySelectorAll("[data-cart-action]").forEach(button => {
      button.addEventListener("click", () => {
        const id = button.dataset.productId;
        const action = button.dataset.cartAction;

        if (action === "increase") changeCartQuantity(id, 1);
        if (action === "decrease") changeCartQuantity(id, -1);
        if (action === "remove") removeFromCart(id);
      });
    });

    document.getElementById("gm-checkout")
      ?.addEventListener("click", checkout);

    document.getElementById("gm-clear-cart")
      ?.addEventListener("click", clearCart);
  }

  function addToCart(productId) {
    const product = findPublicProduct(productId);

    if (!product) {
      showMessage("Product not found.", true);
      return;
    }

    const quantity = Number(cart[productId] || 0);
    const stock = Number(product.stock || 0);

    if (quantity >= stock) {
      showMessage("Not enough stock available.", true);
      return;
    }

    cart[productId] = quantity + 1;
    saveCart();
    renderCart();
    showMessage("Product added to your shopping cart.");
  }

  function changeCartQuantity(productId, change) {
    const product = findPublicProduct(productId);

    if (!product) {
      removeFromCart(productId);
      return;
    }

    const quantity = Number(cart[productId] || 0) + change;

    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }

    if (quantity > Number(product.stock || 0) || quantity > 100) {
      showMessage("Not enough stock available.", true);
      return;
    }

    cart[productId] = quantity;
    saveCart();
    renderCart();
  }

  function removeFromCart(productId) {
    delete cart[productId];
    saveCart();
    renderCart();
    showMessage("Product removed from cart.");
  }

  function clearCart() {
    if (!confirm("Are you sure you want to clear your cart?")) return;

    cart = {};
    saveCart();
    renderCart();
    showMessage("Shopping cart cleared.");
  }

  async function checkout() {
    const items = getCartItems();

    if (items.length === 0) {
      showMessage("Your shopping cart is empty.", true);
      return;
    }

    if (!currentUser) {
      showAuthScreen();
      showMessage("Please sign in before placing your order.");
      return;
    }

    for (const item of items) {
      const product = findPublicProduct(item.product_id);

      if (!product || !product.is_active ||
          product.approval_status !== "approved") {
        showMessage("A product is no longer available. Review your cart.", true);
        return;
      }

      if (item.quantity > Number(product.stock || 0)) {
        showMessage("Available stock has changed. Update your cart.", true);
        return;
      }
    }

    if (!confirm("Confirm and place your order?")) return;

    const button = document.getElementById("gm-checkout");

    if (button) {
      button.disabled = true;
      button.textContent = "Processing...";
    }

    showMessage("Submitting your order...");

    try {
      const { data, error } = await supabase.rpc("gm_create_order", {
        p_items: items
      });

      if (error) throw error;

      cart = {};
      saveCart();
      renderCart();

      showMessage("Your order was placed successfully. Order ID: " + data);

      await loadPublicProducts();

    } catch (error) {
      console.error("Checkout error:", error);
      showMessage(error.message || "Unable to place your order.", true);

      if (button) {
        button.disabled = false;
        button.textContent = "Place Order";
      }
    }
  }

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  async function getCurrentUser() {
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      console.error(error.message);
      return null;
    }

    return data.user;
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    currentUser = null;
    currentProfile = null;
    currentSeller = null;

    await loadDashboard();
  }

  function showAuthScreen() {
    app.innerHTML = `
      <section class="auth-section">
        <h2>GLOBAL MARKET</h2>
        <h3>Welcome</h3>

        <div class="auth-form">
          <label>Email
            <input id="gm-email" type="email"
              autocomplete="email" placeholder="Your email" required>
          </label>

          <label>Password
            <input id="gm-password" type="password"
              autocomplete="current-password" placeholder="Password" required>
          </label>

          <button id="gm-login" class="primary" type="button">Sign In</button>
          <button id="gm-register" type="button">Create Account</button>
          <button id="gm-forgot-password" type="button">Forgot Password?</button>
        </div>
      </section>
    `;

    document.getElementById("gm-login").addEventListener("click", login);
    document.getElementById("gm-register").addEventListener("click", register);
    document.getElementById("gm-forgot-password")
      .addEventListener("click", sendPasswordRecovery);
  }

  async function login() {
    const email = document.getElementById("gm-email").value.trim();
    const password = document.getElementById("gm-password").value;

    if (!email || !password) {
      showMessage("Enter your email and password.", true);
      return;
    }

    showMessage("Signing in...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    recoveryMode = false;
    await loadDashboard();
  }

  async function register() {
    const email = document.getElementById("gm-email").value.trim();
    const password = document.getElementById("gm-password").value;

    if (!email || password.length < 8) {
      showMessage("Enter a valid email and a password of at least 8 characters.", true);
      return;
    }

    showMessage("Creating account...");

    const { error } = await supabase.auth.signUp({ email, password });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Registration successful. Check your email to confirm your account.");
  }

  async function sendPasswordRecovery() {
    const email = document.getElementById("gm-email").value.trim();

    if (!email) {
      showMessage("Enter your email address first.", true);
      return;
    }

    showMessage("Sending password recovery email...");

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Password recovery email sent. Check your inbox.");
  }

  // --------------------------------------------------
  // PASSWORD RECOVERY
  // --------------------------------------------------

  function showPasswordRecovery() {
    recoveryMode = true;

    app.innerHTML = `
      <section class="auth-section">
        <h2>GLOBAL MARKET</h2>
        <h3>Reset Your Password</h3>

        <div class="auth-form">
          <label>New Password
            <input id="gm-new-password" type="password"
              minlength="8" autocomplete="new-password">
          </label>

          <label>Confirm Password
            <input id="gm-confirm-password" type="password"
              minlength="8" autocomplete="new-password">
          </label>

          <button id="gm-save-password" class="primary" type="button">
            Save New Password
          </button>
        </div>
      </section>
    `;

    document.getElementById("gm-save-password")
      .addEventListener("click", saveNewPassword);
  }

  async function saveNewPassword() {
    const password = document.getElementById("gm-new-password").value;
    const confirmation = document.getElementById("gm-confirm-password").value;

    if (password.length < 8) {
      showMessage("Password must contain at least 8 characters.", true);
      return;
    }

    if (password !== confirmation) {
      showMessage("Passwords do not match.", true);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    recoveryMode = false;
    await supabase.auth.signOut();

    currentUser = null;
    currentProfile = null;
    currentSeller = null;

    showAuthScreen();
    showMessage("Password changed successfully. Please sign in.");
  }

  // --------------------------------------------------
  // PROFILE
  // --------------------------------------------------

  async function loadOrCreateProfile() {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;
    if (data) return data;

    const { data: created, error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: currentUser.id,
        full_name: currentUser.user_metadata?.full_name || ""
      })
      .select("id, full_name, role")
      .single();

    if (insertError) throw insertError;
    return created;
  }

  // --------------------------------------------------
  // BUYER DASHBOARD
  // --------------------------------------------------

  function showBuyerScreen() {
    app.innerHTML = `
      <section class="dashboard">
        <div class="dashboard-card">
          <h2>Welcome to Global Market</h2>
          <p>Your account is ready.</p>

          <button id="gm-become-seller" class="primary" type="button">
            Become a Seller
          </button>

          <button id="gm-logout" type="button">Sign Out</button>
        </div>
      </section>
    `;

    document.getElementById("gm-become-seller")
      .addEventListener("click", showSellerRegistration);

    document.getElementById("gm-logout")
      .addEventListener("click", logout);
  }

  // --------------------------------------------------
  // SELLER REGISTRATION
  // --------------------------------------------------

  function showSellerRegistration() {
    app.innerHTML = `
      <section class="dashboard">
        <div class="dashboard-card">
          <h2>Seller Registration</h2>
          <p>Monthly membership: €10.00</p>
          <p>Marketplace commission: 3%</p>

          <div class="product-form">
            <label>Store Name
              <input id="gm-store-name" type="text" required>
            </label>

            <label>Owner Name
              <input id="gm-owner-name" type="text">
            </label>

            <label>Country
              <input id="gm-country" type="text" required>
            </label>

            <label>Phone
              <input id="gm-phone" type="tel">
            </label>

            <label>Store Description
              <textarea id="gm-store-description"></textarea>
            </label>

            <button id="gm-submit-seller" class="primary" type="button">
              Submit Application
            </button>

            <button id="gm-back" type="button">Back</button>
          </div>
        </div>
      </section>
    `;

    document.getElementById("gm-back")
      .addEventListener("click", showBuyerScreen);

    document.getElementById("gm-submit-seller")
      .addEventListener("click", submitSellerApplication);
  }

  async function submitSellerApplication() {
    const storeName = document.getElementById("gm-store-name").value.trim();
    const ownerName = document.getElementById("gm-owner-name").value.trim();
    const country = document.getElementById("gm-country").value.trim();
    const phone = document.getElementById("gm-phone").value.trim();
    const description = document.getElementById("gm-store-description").value.trim();

    if (!requireValue(storeName, "Store name is required.")) return;
    if (!requireValue(country, "Country is required.")) return;

    showMessage("Submitting seller application...");

    const { error } = await supabase
      .from("sellers")
      .insert({
        user_id: currentUser.id,
        store_name: storeName,
        owner_name: ownerName,
        email: currentUser.email,
        country,
        phone,
        description
      });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Application submitted. Please wait for admin approval.");
    await loadDashboard();
  }

  // --------------------------------------------------
  // SELLER DASHBOARD
  // --------------------------------------------------

  async function showSellerDashboard(seller) {
    currentSeller = seller;

    const active = subscriptionIsActive(seller);

    const expired =
      seller.subscription_status === "active" &&
      seller.subscription_expires_at &&
      new Date(seller.subscription_expires_at).getTime() <= Date.now();

    app.innerHTML = `
      <section class="dashboard">
        <div class="dashboard-header">
          <div>
            <p class="eyebrow">YOUR STORE</p>
            <h2>Seller Dashboard</h2>
            <h3>${escapeHTML(seller.store_name)}</h3>
          </div>
          <button id="gm-logout" type="button">Sign Out</button>
        </div>

        <div class="dashboard-card">
          <h3>Store Information</h3>

          <p>Store status:
            <strong>${seller.is_approved ? "Approved" : "Pending approval"}</strong>
          </p>

          <p>Subscription:
            <strong>${escapeHTML(seller.subscription_status || "Pending")}</strong>
          </p>

          <p>Monthly subscription: €${Number(seller.subscription_price_eur ?? 10).toFixed(2)}</p>
          <p>Commission: ${Number(seller.commission_rate ?? 3)}%</p>
          <p>Subscription expires: ${formatDate(seller.subscription_expires_at)}</p>

          ${
            !seller.is_approved
              ? "<p>Your store is waiting for admin approval.</p>"
              : !active
                ? `<p>${expired ? "Your subscription has expired." : "Your subscription is not active."} Please contact the administrator.</p>`
                : "<p>Your seller membership is active.</p>"
          }
        </div>

        ${
          active
            ? `
              <div class="dashboard-card">
                <h3>Add New Product</h3>

                <div class="product-form">
                  <label>Product Name
                    <input id="gm-product-name" type="text">
                  </label>

                  <label>Price (EUR)
                    <input id="gm-product-price" type="number" min="0.01" step="0.01">
                  </label>

                  <label>Category
                    <input id="gm-product-category" type="text">
                  </label>

                  <label>Image URL
                    <input id="gm-product-image" type="url">
                  </label>

                  <label>Description
                    <textarea id="gm-product-description"></textarea>
                  </label>

                  <label>Stock Quantity
                    <input id="gm-product-stock" type="number" min="0" value="1">
                  </label>

                  <button id="gm-add-product" class="primary" type="button">
                    Submit Product
                  </button>
                </div>
              </div>
            `
            : ""
        }

        <div class="dashboard-card">
          <h3>My Products</h3>
          <div id="gm-my-products">Loading products...</div>
        </div>
      </section>
    `;

    document.getElementById("gm-logout")
      .addEventListener("click", logout);

    if (active) {
      document.getElementById("gm-add-product")
        .addEventListener("click", addProduct);
    }

    await loadMyProducts(seller);
  }

  // --------------------------------------------------
  // ADD PRODUCT
  // --------------------------------------------------

  async function addProduct() {
    const name = document.getElementById("gm-product-name").value.trim();
    const price = Number(document.getElementById("gm-product-price").value);
    const category = document.getElementById("gm-product-category").value.trim();
    const imageInput = document.getElementById("gm-product-image").value.trim();
    const description = document.getElementById("gm-product-description").value.trim();
    const stock = Number(document.getElementById("gm-product-stock").value);

    if (!requireValue(name, "Product name is required.")) return;

    if (!Number.isFinite(price) || price <= 0) {
      showMessage("Enter a valid product price.", true);
      return;
    }

    if (!Number.isInteger(stock) || stock < 0) {
      showMessage("Enter a valid stock quantity.", true);
      return;
    }

    let image = null;

    if (imageInput) {
      image = validHttpUrl(imageInput);
      if (!image) {
        showMessage("Image URL must start with http:// or https://.", true);
        return;
      }
    }

    showMessage("Submitting product...");

    const { error } = await supabase
      .from("products")
      .insert({
        seller_id: currentSeller.id,
        name,
        name_en: name,
        price,
        price_eur: price,
        category,
        image_url: image,
        description,
        description_en: description,
        stock
      });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Product submitted for admin approval.");
    await loadMyProducts(currentSeller);
  }

  // --------------------------------------------------
  // MY PRODUCTS
  // --------------------------------------------------

  async function loadMyProducts(seller) {
    const container = document.getElementById("gm-my-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("seller_id", seller.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Unable to load products: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No products yet.</p>";
      return;
    }

    const active = subscriptionIsActive(seller);

    container.innerHTML = data.map(product => `
      <article class="gm-product-item dashboard-card">
        <h4>${escapeHTML(product.name)}</h4>
        <p>Price: €${Number(product.price_eur ?? product.price).toFixed(2)}</p>
        <p>Status: ${escapeHTML(product.approval_status || "Pending")}</p>
        <p>Stock: ${Number(product.stock || 0)}</p>

        ${
          active
            ? `
              <button type="button" data-product-action="edit"
                data-product-id="${escapeHTML(product.id)}">Edit Product</button>

              <button type="button" data-product-action="delete"
                data-product-id="${escapeHTML(product.id)}">Delete Product</button>
            `
            : "<p>Renew your subscription to manage this product.</p>"
        }
      </article>
    `).join("");

    container.querySelectorAll("[data-product-action]").forEach(button => {
      button.addEventListener("click", async () => {
        const productId = button.getAttribute("data-product-id");
        const action = button.getAttribute("data-product-action");
        const product = data.find(item => item.id === productId);

        if (!product) return;

        if (action === "edit") await editProduct(product);
        if (action === "delete") await deleteProduct(product);
      });
    });
  }

  // --------------------------------------------------
  // EDIT PRODUCT
  // --------------------------------------------------

  async function editProduct(product) {
    const name = prompt("Product name:", product.name);
    if (name === null) return;

    const priceInput = prompt("Price in EUR:", product.price_eur ?? product.price);
    if (priceInput === null) return;

    const price = Number(priceInput);

    if (!name.trim() || !Number.isFinite(price) || price <= 0) {
      showMessage("Enter a valid product name and price.", true);
      return;
    }

    const category = prompt("Category:", product.category || "");
    if (category === null) return;

    const description = prompt("Description:", product.description || "");
    if (description === null) return;

    const stockInput = prompt("Stock quantity:", product.stock ?? 0);
    if (stockInput === null) return;

    const stock = Number(stockInput);

    if (!Number.isInteger(stock) || stock < 0) {
      showMessage("Enter a valid stock quantity.", true);
      return;
    }

    const imageInput = prompt("Image URL (leave empty for no image):", product.image_url || "");
    if (imageInput === null) return;

    let image = null;

    if (imageInput.trim()) {
      image = validHttpUrl(imageInput.trim());
      if (!image) {
        showMessage("Invalid image URL.", true);
        return;
      }
    }

    showMessage("Updating product...");

    const { error } = await supabase
      .from("products")
      .update({
        name: name.trim(),
        name_en: name.trim(),
        price,
        price_eur: price,
        category: category.trim(),
        description: description.trim(),
        description_en: description.trim(),
        stock,
        image_url: image
      })
      .eq("id", product.id)
      .eq("seller_id", currentSeller.id);

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Product updated successfully.");
    await loadMyProducts(currentSeller);
  }

  // --------------------------------------------------
  // DELETE PRODUCT
  // --------------------------------------------------

  async function deleteProduct(product) {
    if (!confirm(`Delete "${product.name}"?`)) return;

    showMessage("Deleting product...");

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id)
      .eq("seller_id", currentSeller.id);

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Product deleted.");
    await loadMyProducts(currentSeller);
  }

  // ادامه کد در قسمت دوم

  // --------------------------------------------------
  // ADMIN DASHBOARD
  // --------------------------------------------------

  async function showAdminDashboard() {
    app.innerHTML = `
      <section class="dashboard">
        <div class="dashboard-header">
          <div>
            <p class="eyebrow">GLOBAL MARKET</p>
            <h2>Admin Dashboard</h2>
          </div>
          <button id="gm-admin-logout" type="button">Sign Out</button>
        </div>

        <div class="dashboard-card">
          <h3>Seller Management</h3>
          <div id="gm-admin-sellers">Loading sellers...</div>
        </div>

        <div class="dashboard-card">
          <h3>Product Management</h3>
          <div id="gm-admin-products">Loading products...</div>
        </div>
      </section>
    `;

    document.getElementById("gm-admin-logout")
      .addEventListener("click", logout);

    await loadAdminSellers();
    await loadAdminProducts();
  }

  // --------------------------------------------------
  // ADMIN SELLER MANAGEMENT
  // --------------------------------------------------

  async function loadAdminSellers() {
    const container = document.getElementById("gm-admin-sellers");
    if (!container) return;

    const { data, error } = await supabase
      .from("sellers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Unable to load sellers: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No seller applications found.</p>";
      return;
    }

    container.innerHTML = data.map(seller => `
      <article class="gm-product-item dashboard-card">
        <h4>${escapeHTML(seller.store_name)}</h4>

        <p>Owner: ${escapeHTML(seller.owner_name)}</p>
        <p>Email: ${escapeHTML(seller.email)}</p>
        <p>Country: ${escapeHTML(seller.country)}</p>
        <p>Description: ${escapeHTML(seller.description)}</p>

        <p>Approval: ${seller.is_approved ? "Approved" : "Not approved"}</p>
        <p>Subscription: ${escapeHTML(seller.subscription_status || "Pending")}</p>

        <p>Monthly fee: €${Number(seller.subscription_price_eur ?? 10).toFixed(2)}</p>
        <p>Commission: ${Number(seller.commission_rate ?? 3)}%</p>
        <p>Expiry: ${formatDate(seller.subscription_expires_at)}</p>

        <button type="button"
          data-seller-action="approve"
          data-seller-id="${escapeHTML(seller.id)}">
          Approve Store
        </button>

        <button type="button"
          data-seller-action="reject"
          data-seller-id="${escapeHTML(seller.id)}">
          Reject Store
        </button>

        <button type="button"
          data-seller-action="activate"
          data-seller-id="${escapeHTML(seller.id)}"
          ${!seller.is_approved ? "disabled" : ""}>
          Activate 30-Day Subscription
        </button>

        <button type="button"
          data-seller-action="suspend"
          data-seller-id="${escapeHTML(seller.id)}">
          Suspend Subscription
        </button>
      </article>
    `).join("");

    container.querySelectorAll("[data-seller-action]").forEach(button => {
      button.addEventListener("click", async () => {
        const sellerId = button.dataset.sellerId;
        const action = button.dataset.sellerAction;
        const seller = data.find(item => item.id === sellerId);

        if (!seller) return;

        if (action === "activate" && !seller.is_approved) {
          showMessage("Approve the store before activating its subscription.", true);
          return;
        }

        const messages = {
          approve: "Approve this seller store?",
          reject: "Reject this seller store?",
          activate: "Activate a new 30-day subscription?",
          suspend: "Suspend this seller subscription?"
        };

        if (!confirm(messages[action])) return;

        showMessage("Updating seller...");

        let result;

        if (action === "approve" || action === "reject") {
          result = await supabase.rpc(
            "gm_admin_set_seller_approval",
            {
              p_seller_id: sellerId,
              p_approved: action === "approve"
            }
          );

          if (!result.error && action === "reject") {
            result = await supabase.rpc(
              "gm_admin_suspend_seller_subscription",
              { p_seller_id: sellerId }
            );
          }

        } else if (action === "activate") {
          result = await supabase.rpc(
            "gm_admin_activate_seller_subscription",
            { p_seller_id: sellerId }
          );

        } else if (action === "suspend") {
          result = await supabase.rpc(
            "gm_admin_suspend_seller_subscription",
            { p_seller_id: sellerId }
          );
        }

        if (result?.error) {
          showMessage(result.error.message, true);
          return;
        }

        showMessage("Seller information updated successfully.");
        await loadAdminSellers();
      });
    });
  }

  // --------------------------------------------------
  // ADMIN PRODUCT MANAGEMENT
  // --------------------------------------------------

  async function loadAdminProducts() {
    const container = document.getElementById("gm-admin-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Unable to load products: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = data.map(product => `
      <article class="gm-product-item dashboard-card">
        <h4>${escapeHTML(product.name)}</h4>

        <p>Price: €${Number(product.price_eur ?? product.price).toFixed(2)}</p>
        <p>Category: ${escapeHTML(product.category)}</p>
        <p>Status: ${escapeHTML(product.approval_status || "Pending")}</p>
        <p>Stock: ${Number(product.stock || 0)}</p>

        <button type="button"
          data-product-action="approve"
          data-product-id="${escapeHTML(product.id)}">
          Approve Product
        </button>

        <button type="button"
          data-product-action="reject"
          data-product-id="${escapeHTML(product.id)}">
          Reject Product
        </button>
      </article>
    `).join("");

    container.querySelectorAll("[data-product-action]").forEach(button => {
      button.addEventListener("click", async () => {
        const productId = button.dataset.productId;
        const action = button.dataset.productAction;

        const approvalStatus = action === "approve"
          ? "approved"
          : "rejected";

        if (!confirm(
          action === "approve"
            ? "Approve this product?"
            : "Reject this product?"
        )) return;

        showMessage("Updating product status...");

        const { error } = await supabase.rpc(
          "gm_admin_set_product_approval",
          {
            p_product_id: productId,
            p_status: approvalStatus
          }
        );

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage("Product status updated successfully.");

        await loadAdminProducts();
        await loadPublicProducts();
      });
    });
  }

  // --------------------------------------------------
  // PUBLIC MARKETPLACE
  // --------------------------------------------------

  async function loadPublicProducts() {
    const container = document.getElementById("gm-public-products");
    if (!container) return;

    container.innerHTML = "<p>Loading products...</p>";

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Unable to load products: " + error.message;
      return;
    }

    publicProductsCache = data || [];

    renderPublicProducts();
    renderCart();
  }

  // --------------------------------------------------
  // PRODUCT SEARCH AND CATEGORY FILTER
  // --------------------------------------------------

  function renderPublicProducts() {
    const container = document.getElementById("gm-public-products");
    if (!container) return;

    const searchInput = document.getElementById("gm-search");
    const categorySelect = document.getElementById("gm-category-filter");

    const search = searchInput
      ? searchInput.value.trim().toLowerCase()
      : "";

    const category = categorySelect
      ? categorySelect.value
      : "";

    const filtered = publicProductsCache.filter(product => {
      const name = String(product.name_en || product.name || "").toLowerCase();
      const description = String(
        product.description_en || product.description || ""
      ).toLowerCase();

      const matchesSearch =
        !search ||
        name.includes(search) ||
        description.includes(search);

      const matchesCategory =
        !category ||
        category === "all" ||
        product.category === category;

      return matchesSearch && matchesCategory;
    });

    if (filtered.length === 0) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = filtered.map(product => {
      const image = validHttpUrl(product.image_url);
      const price = getProductPrice(product);
      const stock = Number(product.stock || 0);

      return `
        <article class="gm-public-product dashboard-card">
          ${
            image
              ? `<img src="${escapeHTML(image)}"
                  alt="${escapeHTML(product.name)}"
                  loading="lazy"
                  style="width:100%;max-height:220px;object-fit:contain;">`
              : ""
          }

          <h3>${escapeHTML(product.name_en || product.name)}</h3>

          <p>${escapeHTML(
            product.description_en || product.description || ""
          )}</p>

          <p>Category: ${escapeHTML(product.category)}</p>

          <h3>€${Number.isFinite(price) ? price.toFixed(2) : "0.00"}</h3>

          <p>Stock: ${stock}</p>

          <button
            type="button"
            data-add-to-cart="${escapeHTML(product.id)}"
            ${stock <= 0 ? "disabled" : ""}>
            ${stock <= 0 ? "Out of Stock" : "Add to Cart"}
          </button>
        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-add-to-cart]").forEach(button => {
      button.addEventListener("click", () => {
        addToCart(button.dataset.addToCart);
      });
    });
  }

  // --------------------------------------------------
  // SEARCH EVENTS
  // --------------------------------------------------

  const searchElement = document.getElementById("gm-search");

  if (searchElement) {
    searchElement.addEventListener("input", renderPublicProducts);
  }

  const categoryElement = document.getElementById("gm-category-filter");

  if (categoryElement) {
    categoryElement.addEventListener("change", renderPublicProducts);
  }

  // --------------------------------------------------
  // DASHBOARD ROUTING
  // --------------------------------------------------

  async function loadDashboard() {
    try {
      currentUser = await getCurrentUser();

      if (!currentUser) {
        currentProfile = null;
        currentSeller = null;
        showAuthScreen();
        return;
      }

      currentProfile = await loadOrCreateProfile();

      if (currentProfile.role === "admin") {
        currentSeller = null;
        await showAdminDashboard();
        return;
      }

      const { data: seller, error } = await supabase
        .from("sellers")
        .select("*")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (error) throw error;

      if (seller) {
        await showSellerDashboard(seller);
        return;
      }

      currentSeller = null;
      showBuyerScreen();

    } catch (error) {
      console.error("Dashboard error:", error);
      showMessage(error.message || "Unable to load dashboard.", true);
    }
  }

  // --------------------------------------------------
  // APPLICATION START
  // --------------------------------------------------

  async function startGlobalMarket() {
    if (recoveryMode) {
      showPasswordRecovery();
      return;
    }

    await loadPublicProducts();
    await loadDashboard();
  }

  // --------------------------------------------------
  // AUTH STATE CHANGES
  // --------------------------------------------------

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      showPasswordRecovery();
      return;
    }

    if (event === "SIGNED_OUT") {
      currentUser = null;
      currentProfile = null;
      currentSeller = null;
      return;
    }

    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
      if (recoveryMode) return;

      setTimeout(() => {
        loadDashboard();
      }, 0);
    }
  });

  // --------------------------------------------------
  // RUN APPLICATION
  // --------------------------------------------------

  startGlobalMarket();

})();
