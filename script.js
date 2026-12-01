
(() => {
  "use strict";

  const supabase = window.supabaseClient;
  const app = document.getElementById("global-market-app");

  if (!supabase || !app) {
    console.error("GLOBAL MARKET: Supabase or app container missing.");
    return;
  }

  const CART_KEY = "global_market_cart";
  const money = value => "€" + Number(value || 0).toFixed(2);

  let currentUser = null;
  let currentProfile = null;
  let currentSeller = null;
  let publicProducts = [];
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
      "background:" + (type === "error" ? "#fee2e2" :
      type === "success" ? "#dcfce7" : "#e0f2fe") +
      ";color:#222;";

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearMessage() {
    const box = document.getElementById("gm-message");
    if (box) box.remove();
  }

  function readCart() {
    try {
      const value = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  }

  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }

  function getPrice(product) {
    return Number(product.price_eur ?? product.price ?? 0);
  }

  function getProductName(product) {
    return product.name_en || product.name || "Product";
  }

  function getProductImage(product) {
    const url = product.image_url || "";
    if (!/^https?:\/\//i.test(url)) return "";
    return url;
  }

  function formatDate(value) {
    if (!value) return "Not available";
    return new Date(value).toLocaleString();
  }

  function isValidQuantity(value) {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 100;
  }

  function subscriptionIsActive(seller) {
    if (!seller) return false;

    return seller.is_approved === true &&
      seller.subscription_status === "active" &&
      seller.subscription_expires_at &&
      new Date(seller.subscription_expires_at).getTime() > Date.now();
  }

  function header(title = "GLOBAL MARKET") {
    return `
      <header class="gm-header">
        <h1>${escapeHTML(title)}</h1>
        <p>Smart Global Marketplace</p>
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
      #global-market-app * { box-sizing:border-box; }
      .gm-header {
        background:#147d62;color:white;padding:22px;
        border-radius:12px;margin-bottom:20px;
      }
      .gm-header h1 { margin:0 0 6px;font-size:26px; }
      .gm-header p { margin:0; }
      .gm-panel {
        background:#fff;border:1px solid #e1e8e4;
        border-radius:12px;padding:16px;margin:16px 0;
      }
      .gm-grid {
        display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));
        gap:14px;
      }
      .gm-card {
        border:1px solid #e1e8e4;border-radius:10px;
        padding:12px;background:white;min-width:0;
      }
      .gm-card img {
        width:100%;height:160px;object-fit:cover;
        border-radius:8px;background:#f2f5f3;
      }
      .gm-card h3 { margin:10px 0 6px; }
      .gm-price { color:#147d62;font-weight:bold;font-size:18px; }
      .gm-button, #global-market-app button {
        border:0;border-radius:7px;padding:10px 14px;
        background:#147d62;color:white;cursor:pointer;
        margin:4px 3px 4px 0;
      }
      .gm-button.secondary { background:#64748b; }
      .gm-button.danger { background:#b91c1c; }
      #global-market-app input,
      #global-market-app select,
      #global-market-app textarea {
        display:block;width:100%;padding:11px;margin:7px 0 13px;
        border:1px solid #cbd5d1;border-radius:7px;
        background:white;color:#222;
      }
      .gm-form { max-width:600px; }
      .gm-row {
        display:flex;gap:10px;flex-wrap:wrap;
        align-items:center;justify-content:space-between;
      }
      .gm-muted { color:#64748b;font-size:14px; }
      .gm-table-wrap { overflow-x:auto; }
      .gm-table {
        width:100%;border-collapse:collapse;min-width:600px;
      }
      .gm-table th,.gm-table td {
        padding:10px;border-bottom:1px solid #e2e8f0;
        text-align:left;vertical-align:top;
      }
      .gm-table th { background:#f1f5f3; }
      .gm-section-title { margin:24px 0 10px; }
      .gm-status { font-weight:bold;text-transform:capitalize; }
      .gm-cart-line {
        display:flex;gap:10px;justify-content:space-between;
        border-bottom:1px solid #e2e8f0;padding:10px 0;
      }
      @media(max-width:600px) {
        #global-market-app { padding:10px; }
        .gm-header h1 { font-size:22px; }
      }
    `;
    document.head.appendChild(style);
  }

  function authScreen() {
    app.innerHTML = `
      ${header()}
      <section class="gm-panel gm-form">
        <h2>Sign in</h2>
        <form id="gm-login-form">
          <label>Email</label>
          <input type="email" name="email" required autocomplete="email">
          <label>Password</label>
          <input type="password" name="password" required
            autocomplete="current-password">
          <button type="submit">Sign In</button>
        </form>

        <hr>
        <h2>Create an account</h2>
        <form id="gm-register-form">
          <label>Full name</label>
          <input name="full_name" required>
          <label>Email</label>
          <input type="email" name="email" required autocomplete="email">
          <label>Password (minimum 8 characters)</label>
          <input type="password" name="password" minlength="8" required
            autocomplete="new-password">
          <button type="submit">Register</button>
        </form>

        <hr>
        <h3>Forgot password?</h3>
        <form id="gm-reset-form">
          <input type="email" name="email" placeholder="Your email" required>
          <button type="submit">Send Password Reset Link</button>
        </form>
      </section>
    `;
  }

  function recoveryScreen() {
    app.innerHTML = `
      ${header()}
      <section class="gm-panel gm-form">
        <h2>Set a new password</h2>
        <form id="gm-recovery-form">
          <label>New password</label>
          <input type="password" name="password" minlength="8" required>
          <button type="submit">Update Password</button>
        </form>
      </section>
    `;
  }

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
        <h2>Explore the Marketplace</h2>
        <input id="gm-search" type="search"
          placeholder="Search products...">
        <select id="gm-category-filter">
          <option value="">All Categories</option>
        </select>
        <div id="gm-public-products" class="gm-grid">
          Loading products...
        </div>
      </section>

      <section class="gm-panel" id="gm-cart-panel">
        <h2>Shopping Cart</h2>
        <div id="gm-cart-items"></div>
        <div class="gm-row">
          <strong id="gm-cart-total">Total: €0.00</strong>
          <button data-action="checkout">Place Order</button>
        </div>
      </section>

      <section class="gm-panel">
        <h2>My Orders</h2>
        <div id="gm-my-orders">Loading orders...</div>
      </section>
    `;

    attachBuyerSearch();
    loadPublicProducts();
    renderCart();
    loadMyOrders();
  }

  function attachBuyerSearch() {
    const search = document.getElementById("gm-search");
    const category = document.getElementById("gm-category-filter");

    if (search) search.addEventListener("input", renderPublicProducts);
    if (category) category.addEventListener("change", renderPublicProducts);
  }

  async function loadPublicProducts() {
    const container = document.getElementById("gm-public-products");
    if (!container) return;

    container.textContent = "Loading products...";

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load products: " + error.message;
      return;
    }

    publicProducts = data || [];

    const categorySelect = document.getElementById("gm-category-filter");
    if (categorySelect) {
      const previous = categorySelect.value;
      const categories = [...new Set(
        publicProducts.map(p => p.category).filter(Boolean)
      )].sort();

      categorySelect.innerHTML =
        '<option value="">All Categories</option>' +
        categories.map(c =>
          `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`
        ).join("");

      categorySelect.value = previous;
    }

    renderPublicProducts();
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

      const matchesSearch =
        !search || name.includes(search) || description.includes(search);

      const matchesCategory =
        !category || product.category === category;

      return matchesSearch && matchesCategory;
    });

    if (!filtered.length) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = filtered.map(product => {
      const image = getProductImage(product);
      const stock = Number(product.stock || 0);

      return `
        <article class="gm-card">
          ${image
            ? `<img src="${escapeHTML(image)}" alt="">`
            : `<div style="height:160px;background:#f1f5f3;
                 display:grid;place-items:center">No image</div>`
          }
          <h3>${escapeHTML(getProductName(product))}</h3>
          <p>${escapeHTML(
            product.description_en || product.description || ""
          )}</p>
          <p class="gm-muted">
            Category: ${escapeHTML(product.category || "General")}
          </p>
          <p class="gm-price">${money(getPrice(product))}</p>
          <p class="gm-muted">Stock: ${stock}</p>
          <button data-action="add-cart"
            data-id="${escapeHTML(product.id)}"
            ${stock <= 0 ? "disabled" : ""}>
            Add to Cart
          </button>
        </article>
      `;
    }).join("");
  }

  function addToCart(productId) {
    const product = publicProducts.find(p => String(p.id) === String(productId));

    if (!product) {
      showMessage("Product not found. Please refresh the marketplace.", "error");
      return;
    }

    const currentQuantity = Number(cart[productId] || 0);
    const stock = Number(product.stock || 0);

    if (currentQuantity + 1 > stock) {
      showMessage("There is not enough stock available.", "error");
      return;
    }

    cart[productId] = currentQuantity + 1;
    saveCart();
    renderCart();
    showMessage("Product added to your cart.", "success");
  }

  function changeCartQuantity(productId, amount) {
    const product = publicProducts.find(p => String(p.id) === String(productId));
    if (!product) return;

    const next = Number(cart[productId] || 0) + amount;

    if (next <= 0) {
      delete cart[productId];
    } else if (next > Number(product.stock || 0)) {
      showMessage("Not enough stock available.", "error");
      return;
    } else {
      cart[productId] = next;
    }

    saveCart();
    renderCart();
  }

  function removeCartItem(productId) {
    delete cart[productId];
    saveCart();
    renderCart();
  }

  function renderCart() {
    const container = document.getElementById("gm-cart-items");
    const totalElement = document.getElementById("gm-cart-total");
    if (!container || !totalElement) return;

    const entries = Object.entries(cart);
    let total = 0;

    if (!entries.length) {
      container.innerHTML = "<p>Your cart is empty.</p>";
      totalElement.textContent = "Total: €0.00";
      return;
    }

    const lines = entries.map(([id, quantity]) => {
      const product = publicProducts.find(p => String(p.id) === String(id));

      if (!product) {
        return `
          <div class="gm-cart-line">
            <span>Product ${escapeHTML(id)} — unavailable</span>
            <button class="gm-button danger"
              data-action="remove-cart" data-id="${escapeHTML(id)}">
              Remove
            </button>
          </div>
        `;
      }

      const price = getPrice(product);
      const qty = Number(quantity);
      total += price * qty;

      return `
        <div class="gm-cart-line">
          <div>
            <strong>${escapeHTML(getProductName(product))}</strong>
            <div class="gm-muted">${money(price)} each</div>
            <div>Quantity: ${qty}</div>
          </div>
          <div>
            <button data-action="cart-minus"
              data-id="${escapeHTML(id)}">−</button>
            <button data-action="cart-plus"
              data-id="${escapeHTML(id)}">+</button>
            <button class="gm-button danger"
              data-action="remove-cart"
              data-id="${escapeHTML(id)}">Remove</button>
          </div>
        </div>
      `;
    });

    container.innerHTML = lines.join("");
    totalElement.textContent = "Total: " + money(total);
  }

  async function checkout() {
    if (!currentUser) {
      showMessage("Please sign in before placing an order.", "error");
      return;
    }

    const items = Object.entries(cart)
      .filter(([, quantity]) => Number(quantity) > 0)
      .map(([product_id, quantity]) => ({
        product_id,
        quantity: Number(quantity)
      }));

    if (!items.length) {
      showMessage("Your shopping cart is empty.", "error");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to place this order?"
    );

    if (!confirmed) return;

    const button = document.querySelector('[data-action="checkout"]');
    if (button) button.disabled = true;

    try {
      /*
       * The database function calculates prices itself.
       * Do not send prices from the browser.
       */
      const { data, error } = await supabase.rpc("gm_create_order", {
        p_items: items
      });

      if (error) throw error;

      cart = {};
      saveCart();
      renderCart();

      showMessage(
        "Order successfully placed. Order ID: " + data,
        "success"
      );

      await loadPublicProducts();
      await loadMyOrders();
    } catch (error) {
      showMessage("Could not place order: " + error.message, "error");
    } finally {
      if (button) button.disabled = false;
    }
  }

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

    const { data: items, error: itemError } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds);

    if (itemError) {
      container.textContent =
        "Orders loaded, but order details could not be loaded: " +
        itemError.message;
      return;
    }

    const productIds = [...new Set((items || []).map(i => i.product_id))];
    let products = [];

    if (productIds.length) {
      const result = await supabase
        .from("products")
        .select("id,name,name_en")
        .in("id", productIds);

      products = result.data || [];
    }

    const productMap = {};
    products.forEach(p => {
      productMap[p.id] = getProductName(p);
    });

    container.innerHTML = orders.map(order => {
      const orderItems = (items || []).filter(
        item => String(item.order_id) === String(order.id)
      );

      return `
        <div class="gm-card" style="margin-bottom:12px">
          <div class="gm-row">
            <strong>Order #${escapeHTML(order.id)}</strong>
            <span class="gm-status">${escapeHTML(order.status)}</span>
          </div>
          <p class="gm-muted">${formatDate(order.created_at)}</p>
          <p><strong>Total: ${money(order.total)}</strong></p>
          <ul>
            ${orderItems.map(item => `
              <li>
                ${escapeHTML(productMap[item.product_id] || "Product")}
                — ${Number(item.quantity)} × ${money(item.price_eur)}
              </li>
            `).join("")}
          </ul>
        </div>
      `;
    }).join("");
  }

  function sellerRegistrationScreen() {
    app.innerHTML = `
      ${header()}
      <section class="gm-panel gm-form">
        <h2>Become a Seller</h2>
        <p>Seller membership: €10 per month + 3% commission.</p>
        <form id="gm-seller-registration">
          <label>Store name</label>
          <input name="store_name" required>
          <label>Owner name</label>
          <input name="owner_name" required>
          <label>Email</label>
          <input type="email" name="email" required
            value="${escapeHTML(currentUser.email || "")}">
          <label>Country</label>
          <input name="country" required>
          <label>Phone</label>
          <input name="phone">
          <label>Store description</label>
          <textarea name="description" rows="4" required></textarea>
          <button type="submit">Submit Seller Application</button>
          <button type="button" class="gm-button secondary"
            data-action="back-dashboard">Back</button>
        </form>
      </section>
    `;
  }

  async function registerSeller(form) {
    const values = Object.fromEntries(new FormData(form).entries());

    const { data: existing, error: checkError } = await supabase
      .from("sellers")
      .select("id")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (checkError) throw checkError;

    if (existing) {
      showMessage("You already have a seller application or store.", "error");
      return;
    }

    const { error } = await supabase.from("sellers").insert({
      user_id: currentUser.id,
      store_name: values.store_name.trim(),
      owner_name: values.owner_name.trim(),
      email: values.email.trim(),
      country: values.country.trim(),
      phone: values.phone.trim(),
      description: values.description.trim()
    });

    if (error) throw error;

    showMessage(
      "Your seller application has been submitted. Please wait for admin approval.",
      "success"
    );

    await loadDashboard();
  }

  async function loadSeller() {
    const { data, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  function sellerScreen() {
    const active = subscriptionIsActive(currentSeller);

    app.innerHTML = `
      ${header("Seller Dashboard")}
      <section class="gm-panel">
        <div class="gm-row">
          <div>
            <h2>${escapeHTML(currentSeller.store_name)}</h2>
            <p>Seller account: ${active ? "Active" : "Not active"}</p>
            <p>Approval: ${currentSeller.is_approved ? "Approved" : "Pending"}</p>
            <p>Monthly fee: ${money(currentSeller.subscription_price_eur ?? 10)}</p>
            <p>Commission: ${Number(currentSeller.commission_rate ?? 3)}%</p>
            <p>Subscription: ${escapeHTML(currentSeller.subscription_status || "pending")}</p>
            <p>Expiry: ${formatDate(currentSeller.subscription_expires_at)}</p>
          </div>
          <button class="gm-button secondary" data-action="logout">
            Sign Out
          </button>
        </div>
      </section>

      ${active ? `
        <section class="gm-panel gm-form">
          <h2>Add a Product</h2>
          <form id="gm-add-product">
            <label>Product name</label>
            <input name="name" required>
            <label>Product description</label>
            <textarea name="description" rows="3"></textarea>
            <label>Price (EUR)</label>
            <input type="number" name="price" min="0.01"
              step="0.01" required>
            <label>Category</label>
            <input name="category" required>
            <label>Image URL</label>
            <input type="url" name="image_url">
            <label>Stock quantity</label>
            <input type="number" name="stock" min="0" step="1" required>
            <label>Weight (kg)</label>
            <input type="number" name="weight_kg" min="0"
              step="0.01" value="0.5">
            <button type="submit">Add Product</button>
          </form>
        </section>
      ` : `
        <section class="gm-panel">
          <h3>Your seller account is not active.</h3>
          <p>
            Your store must be approved and have an active subscription
            before you can add products.
          </p>
        </section>
      `}

      <section class="gm-panel">
        <h2>My Products</h2>
        <div id="gm-seller-products">Loading products...</div>
      </section>
    `;

    loadSellerProducts();
  }

  async function addProduct(form) {
    if (!subscriptionIsActive(currentSeller)) {
      throw new Error("Your seller subscription is not active.");
    }

    const values = Object.fromEntries(new FormData(form).entries());
    const price = Number(values.price);
    const stock = Number(values.stock);
    const weight = Number(values.weight_kg || 0.5);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error("Enter a valid product price.");
    }

    if (!Number.isInteger(stock) || stock < 0) {
      throw new Error("Enter a valid stock quantity.");
    }

    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error("Enter a valid product weight.");
    }

    const product = {
      seller_id: currentSeller.id,
      name: values.name.trim(),
      name_en: values.name.trim(),
      description: values.description.trim(),
      description_en: values.description.trim(),
      price: price,
      price_eur: price,
      category: values.category.trim(),
      image_url: values.image_url.trim() || null,
      stock: stock,
      weight_kg: weight
    };

    // Database defaults set new products to pending approval.
    const { error } = await supabase.from("products").insert(product);
    if (error) throw error;

    form.reset();
    showMessage("Product submitted. It will appear after admin approval.", "success");
    await loadSellerProducts();
  }

  async function loadSellerProducts() {
    const container = document.getElementById("gm-seller-products");
    if (!container || !currentSeller) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("seller_id", currentSeller.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load products: " + error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = "<p>You have not added any products yet.</p>";
      return;
    }

    container.innerHTML = `
      <div class="gm-table-wrap">
        <table class="gm-table">
          <thead>
            <tr>
              <th>Product</th><th>Price</th><th>Stock</th>
              <th>Approval</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${data.map(product => `
              <tr>
                <td>${escapeHTML(getProductName(product))}</td>
                <td>${money(getPrice(product))}</td>
                <td>${Number(product.stock || 0)}</td>
                <td>${escapeHTML(product.approval_status || "pending")}</td>
                <td>
                  <button data-action="edit-product"
                    data-id="${escapeHTML(product.id)}">Edit</button>
                  <button class="gm-button danger"
                    data-action="delete-product"
                    data-id="${escapeHTML(product.id)}">Delete</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function editProduct(productId) {
    const { data: product, error } = await supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("seller_id", currentSeller.id)
      .single();

    if (error) throw error;

    const name = window.prompt("Product name:", product.name || "");
    if (name === null) return;

    const priceInput = window.prompt(
      "Price in EUR:",
      String(getPrice(product))
    );
    if (priceInput === null) return;

    const price = Number(priceInput);
    if (!name.trim() || !Number.isFinite(price) || price <= 0) {
      throw new Error("Invalid product name or price.");
    }

    const stockInput = window.prompt(
      "Stock quantity:",
      String(product.stock || 0)
    );
    if (stockInput === null) return;

    const stock = Number(stockInput);
    if (!Number.isInteger(stock) || stock < 0) {
      throw new Error("Invalid stock quantity.");
    }

    const { error: updateError } = await supabase
      .from("products")
      .update({
        name: name.trim(),
        name_en: name.trim(),
        price: price,
        price_eur: price,
        stock: stock
      })
      .eq("id", productId)
      .eq("seller_id", currentSeller.id);

    if (updateError) throw updateError;

    showMessage("Product updated.", "success");
    await loadSellerProducts();
  }

  async function deleteProduct(productId) {
    if (!window.confirm("Delete this product?")) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .eq("seller_id", currentSeller.id);

    if (error) throw error;

    showMessage("Product deleted.", "success");
    await loadSellerProducts();
  }

  async function adminScreen() {
    app.innerHTML = `
      ${header("GLOBAL MARKET — Admin Dashboard")}
      <section class="gm-panel">
        <div class="gm-row">
          <h2>Administration</h2>
          <button class="gm-button secondary" data-action="logout">
            Sign Out
          </button>
        </div>
        <p>Manage seller applications, products and customer orders.</p>
      </section>

      <section class="gm-panel">
        <h2>Orders</h2>
        <div id="gm-admin-orders">Loading orders...</div>
      </section>

      <section class="gm-panel">
        <h2>Seller Management</h2>
        <div id="gm-admin-sellers">Loading sellers...</div>
      </section>

      <section class="gm-panel">
        <h2>Product Management</h2>
        <div id="gm-admin-products">Loading products...</div>
      </section>
    `;

    await Promise.all([
      loadAdminOrders(),
      loadAdminSellers(),
      loadAdminProducts()
    ]);
  }

  async function loadAdminOrders() {
    const container = document.getElementById("gm-admin-orders");
    if (!container) return;

    const { data: orders, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load orders: " + error.message;
      return;
    }

    if (!orders || !orders.length) {
      container.innerHTML = "<p>No orders found.</p>";
      return;
    }

    const orderIds = orders.map(o => o.id);

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds);

    if (itemsError) {
      container.textContent =
        "Could not load order items: " + itemsError.message;
      return;
    }

    const productIds = [...new Set((items || []).map(i => i.product_id))];
    let products = [];

    if (productIds.length) {
      const result = await supabase
        .from("products")
        .select("id,name,name_en")
        .in("id", productIds);

      products = result.data || [];
    }

    const productMap = {};
    products.forEach(p => {
      productMap[p.id] = getProductName(p);
    });

    container.innerHTML = `
      <div class="gm-table-wrap">
        <table class="gm-table">
          <thead>
            <tr>
              <th>Order</th><th>Customer ID</th><th>Date</th>
              <th>Items</th><th>Total</th><th>Status</th><th>Update</th>
            </tr>
          </thead>
          <tbody>
            ${orders.map(order => {
              const orderItems = (items || []).filter(
                i => String(i.order_id) === String(order.id)
              );

              return `
                <tr>
                  <td>${escapeHTML(order.id)}</td>
                  <td>${escapeHTML(order.user_id)}</td>
                  <td>${formatDate(order.created_at)}</td>
                  <td>
                    ${orderItems.map(item => `
                      <div>
                        ${escapeHTML(productMap[item.product_id] || "Product")}
                        × ${Number(item.quantity)}
                      </div>
                    `).join("")}
                  </td>
                  <td>${money(order.total)}</td>
                  <td>${escapeHTML(order.status)}</td>
                  <td>
                    <select id="gm-order-status-${escapeHTML(order.id)}">
                      ${["pending","processing","shipped","delivered","cancelled"]
                        .map(status => `
                          <option value="${status}"
                            ${order.status === status ? "selected" : ""}>
                            ${status}
                          </option>
                        `).join("")}
                    </select>
                    <button data-action="update-order"
                      data-id="${escapeHTML(order.id)}">Save</button>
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
    if (!select) throw new Error("Order status field not found.");

    const allowed = [
      "pending", "processing", "shipped", "delivered", "cancelled"
    ];

    if (!allowed.includes(select.value)) {
      throw new Error("Invalid order status.");
    }

    const { error } = await supabase
      .from("orders")
      .update({ status: select.value })
      .eq("id", orderId);

    if (error) throw error;

    showMessage("Order status updated.", "success");
    await loadAdminOrders();
  }

  async function loadAdminSellers() {
    const container = document.getElementById("gm-admin-sellers");
    if (!container) return;

    const { data, error } = await supabase
      .from("sellers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load sellers: " + error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = "<p>No seller applications found.</p>";
      return;
    }

    container.innerHTML = `
      <div class="gm-table-wrap">
        <table class="gm-table">
          <thead>
            <tr>
              <th>Store</th><th>Owner</th><th>Email</th>
              <th>Country</th><th>Approval</th><th>Subscription</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${data.map(seller => `
              <tr>
                <td>${escapeHTML(seller.store_name)}</td>
                <td>${escapeHTML(seller.owner_name)}</td>
                <td>${escapeHTML(seller.email)}</td>
                <td>${escapeHTML(seller.country)}</td>
                <td>${seller.is_approved ? "Approved" : "Pending"}</td>
                <td>${escapeHTML(seller.subscription_status || "pending")}</td>
                <td>
                  <button data-action="seller-approve"
                    data-id="${escapeHTML(seller.id)}">Approve</button>
                  <button class="gm-button danger"
                    data-action="seller-reject"
                    data-id="${escapeHTML(seller.id)}">Reject</button>
                  <button data-action="seller-activate"
                    data-id="${escapeHTML(seller.id)}">Activate 30 Days</button>
                  <button class="gm-button secondary"
                    data-action="seller-suspend"
                    data-id="${escapeHTML(seller.id)}">Suspend</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function setSellerApproval(sellerId, approved) {
    const { error } = await supabase.rpc(
      "gm_admin_set_seller_approval",
      {
        p_seller_id: sellerId,
        p_is_approved: approved
      }
    );

    if (error) throw error;

    showMessage(
      approved ? "Seller approved." : "Seller rejected.",
      "success"
    );
    await loadAdminSellers();
  }

  async function activateSeller(sellerId) {
    const { error } = await supabase.rpc(
      "gm_admin_activate_seller_subscription",
      { p_seller_id: sellerId }
    );

    if (error) throw error;

    showMessage("30-day subscription activated.", "success");
    await loadAdminSellers();
  }

  async function suspendSeller(sellerId) {
    if (!window.confirm("Suspend this seller subscription?")) return;

    const { error } = await supabase.rpc(
      "gm_admin_suspend_seller_subscription",
      { p_seller_id: sellerId }
    );

    if (error) throw error;

    showMessage("Seller subscription suspended.", "success");
    await loadAdminSellers();
  }

  async function loadAdminProducts() {
    const container = document.getElementById("gm-admin-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Could not load products: " + error.message;
      return;
    }

    if (!data || !data.length) {
      container.innerHTML = "<p>No products found.</p>";
      return;
    }

    container.innerHTML = `
      <div class="gm-table-wrap">
        <table class="gm-table">
          <thead>
            <tr>
              <th>Product</th><th>Price</th><th>Stock</th>
              <th>Approval</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${data.map(product => `
              <tr>
                <td>${escapeHTML(getProductName(product))}</td>
                <td>${money(getPrice(product))}</td>
                <td>${Number(product.stock || 0)}</td>
                <td>${escapeHTML(product.approval_status || "pending")}</td>
                <td>
                  <button data-action="product-approve"
                    data-id="${escapeHTML(product.id)}">Approve</button>
                  <button class="gm-button danger"
                    data-action="product-reject"
                    data-id="${escapeHTML(product.id)}">Reject</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function setProductApproval(productId, status) {
    const { error } = await supabase.rpc(
      "gm_admin_set_product_approval",
      {
        p_product_id: productId,
        p_status: status
      }
    );

    if (error) throw error;

    showMessage("Product status updated.", "success");
    await loadAdminProducts();
  }

  async function loadOrCreateProfile() {
    const { data: existing, error } = await supabase
      .from("profiles")
      .select("id,full_name,role")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    if (existing) {
      currentProfile = existing;
      return existing;
    }

    const fullName =
      currentUser.user_metadata?.full_name ||
      currentUser.email?.split("@")[0] ||
      "User";

    // Never set the role in browser code.
    const { data: created, error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: currentUser.id,
        full_name: fullName
      })
      .select("id,full_name,role")
      .single();

    if (insertError) throw insertError;

    currentProfile = created;
    return created;
  }

  async function loadDashboard() {
    clearMessage();

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) {
      authScreen();
      showMessage(sessionError.message, "error");
      return;
    }

    currentUser = sessionData.session?.user || null;

    if (!currentUser) {
      currentProfile = null;
      currentSeller = null;
      authScreen();
      return;
    }

    try {
      const profile = await loadOrCreateProfile();

      if (profile.role === "admin") {
        currentSeller = null;
        await adminScreen();
        return;
      }

      currentSeller = await loadSeller();

      if (currentSeller) {
        sellerScreen();
      } else {
        buyerScreen();
      }
    } catch (error) {
      app.innerHTML = `${header()}
        <section class="gm-panel">
          <p>Could not load your account: ${escapeHTML(error.message)}</p>
          <button data-action="logout">Sign Out</button>
        </section>`;
    }
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;

    currentUser = null;
    currentProfile = null;
    currentSeller = null;
    authScreen();
  }

  async function handleLogin(form) {
    const values = Object.fromEntries(new FormData(form).entries());

    const { error } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password
    });

    if (error) throw error;
    await loadDashboard();
  }

  async function handleRegister(form) {
    const values = Object.fromEntries(new FormData(form).entries());

    if (values.password.length < 8) {
      throw new Error("Password must contain at least 8 characters.");
    }

    const { error } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        data: {
          full_name: values.full_name.trim()
        }
      }
    });

    if (error) throw error;

    showMessage(
      "Registration submitted. Check your email if confirmation is required.",
      "success"
    );
  }

  async function handlePasswordReset(form) {
    const values = Object.fromEntries(new FormData(form).entries());

    const { error } = await supabase.auth.resetPasswordForEmail(
      values.email.trim(),
      {
        redirectTo: window.location.origin + window.location.pathname
      }
    );

    if (error) throw error;

    showMessage("Password reset email sent. Please check your inbox.", "success");
  }

  async function handleRecovery(form) {
    const values = Object.fromEntries(new FormData(form).entries());

    if (values.password.length < 8) {
      throw new Error("Password must contain at least 8 characters.");
    }

    const { error } = await supabase.auth.updateUser({
      password: values.password
    });

    if (error) throw error;

    window.history.replaceState({}, document.title, window.location.pathname);
    showMessage("Password updated successfully.", "success");
    await loadDashboard();
  }

  async function handleAction(button) {
    const action = button.dataset.action;
    const id = button.dataset.id;

    switch (action) {
      case "logout":
        await logout();
        break;

      case "seller-registration":
        sellerRegistrationScreen();
        break;

      case "back-dashboard":
        await loadDashboard();
        break;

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
        removeCartItem(id);
        break;

      case "checkout":
        await checkout();
        break;

      case "edit-product":
        await editProduct(id);
        break;

      case "delete-product":
        await deleteProduct(id);
        break;

      case "seller-approve":
        await setSellerApproval(id, true);
        break;

      case "seller-reject":
        await setSellerApproval(id, false);
        break;

      case "seller-activate":
        await activateSeller(id);
        break;

      case "seller-suspend":
        await suspendSeller(id);
        break;

      case "product-approve":
        await setProductApproval(id, "approved");
        break;

      case "product-reject":
        await setProductApproval(id, "rejected");
        break;

      case "update-order":
        await updateOrderStatus(id);
        break;
    }
  }

  app.addEventListener("click", async event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    if (button.disabled) return;
    button.disabled = true;

    try {
      clearMessage();
      await handleAction(button);
    } catch (error) {
      showMessage(error.message || "An unexpected error occurred.", "error");
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  });

  app.addEventListener("submit", async event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    const handlers = {
      "gm-login-form": handleLogin,
      "gm-register-form": handleRegister,
      "gm-reset-form": handlePasswordReset,
      "gm-recovery-form": handleRecovery,
      "gm-seller-registration": registerSeller,
      "gm-add-product": addProduct
    };

    const handler = handlers[form.id];
    if (!handler) return;

    event.preventDefault();

    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = true;

    try {
      clearMessage();
      await handler(form);
    } catch (error) {
      showMessage(error.message || "Something went wrong.", "error");
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  async function startGlobalMarket() {
    pageStyles();

    const isRecovery =
      new URLSearchParams(window.location.search).get("type") === "recovery";

    if (isRecovery) {
      recoveryScreen();
      return;
    }

    await loadDashboard();
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;

    // Avoid starting another dashboard load during initial page rendering.
    if (_event === "SIGNED_IN" || _event === "SIGNED_OUT" ||
        _event === "USER_UPDATED") {
      setTimeout(() => loadDashboard(), 0);
    }
  });

  startGlobalMarket().catch(error => {
    app.innerHTML = `${header()}
      <section class="gm-panel">
        <p>GLOBAL MARKET could not start: ${escapeHTML(error.message)}</p>
      </section>`;
  });

})();
