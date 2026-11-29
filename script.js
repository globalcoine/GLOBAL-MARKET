
(() => {
  "use strict";

  const supabase = window.supabaseClient;

  if (!supabase) {
    console.error("GLOBAL MARKET: Supabase connection not found.");
    return;
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const app = document.getElementById("global-market-app");

  if (!app) {
    console.error("GLOBAL MARKET: Seller section not found.");
    return;
  }

  app.className = "auth-section";

  app.innerHTML = `
    <div class="auth-form">
      <h2>GLOBAL MARKET Account</h2>
      <p>Sign in or create your account to start selling worldwide.</p>

      <div id="gm-auth">
        <label for="gm-email">Email</label>
        <input id="gm-email" type="email" placeholder="Your email">

        <label for="gm-password">Password</label>
        <input id="gm-password" type="password" placeholder="Your password">

        <button id="gm-login" type="button">Sign In</button>
        <button id="gm-register" type="button">Create Account</button>
        <button id="gm-forgot" type="button">Forgot Password?</button>
      </div>

      <div id="gm-message" class="auth-message" aria-live="polite"></div>
      <div id="gm-dashboard"></div>
    </div>
  `;

  const emailInput = document.getElementById("gm-email");
  const passwordInput = document.getElementById("gm-password");
  const authBox = document.getElementById("gm-auth");
  const message = document.getElementById("gm-message");
  const dashboard = document.getElementById("gm-dashboard");

  let recoveringPassword = false;

  function showMessage(text, error = false) {
    message.textContent = text;
    message.style.color = error ? "#b42318" : "#147d62";
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  async function register() {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || password.length < 6) {
      showMessage("Enter email and a password of at least 6 characters.", true);
      return;
    }

    showMessage("Creating account...");

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin
      }
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    if (data.session) {
      showMessage("Account created successfully.");
      await loadDashboard();
    } else {
      showMessage("Check your email to confirm your account.");
    }
  }

  async function login() {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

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

    await loadDashboard();
  }

  async function forgotPassword() {
    const email = emailInput.value.trim();

    if (!email) {
      showMessage("Enter your email first.", true);
      return;
    }

    showMessage("Sending recovery email...");

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    showMessage("Recovery email sent. Check your inbox.");
  }

  function showPasswordRecovery() {
    recoveringPassword = true;
    authBox.style.display = "block";
    dashboard.innerHTML = "";

    authBox.innerHTML = `
      <h3>Reset Your Password</h3>
      <label>New Password</label>
      <input id="gm-new-password" type="password">
      <label>Confirm New Password</label>
      <input id="gm-confirm-password" type="password">
      <button id="gm-save-password" type="button">Save New Password</button>
    `;

    document.getElementById("gm-save-password")
      .addEventListener("click", async () => {
        const password = document.getElementById("gm-new-password").value;
        const confirm = document.getElementById("gm-confirm-password").value;

        if (password.length < 6) {
          showMessage("Password must be at least 6 characters.", true);
          return;
        }

        if (password !== confirm) {
          showMessage("Passwords do not match.", true);
          return;
        }

        const { error } = await supabase.auth.updateUser({ password });

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage("Password updated successfully.");
        recoveringPassword = false;
        await supabase.auth.signOut();
        window.location.reload();
      });
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    window.location.reload();
  }

  // CHECK USER ROLE

  async function loadDashboard() {
    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      dashboard.innerHTML = "";
      authBox.style.display = "block";
      return;
    }

    const user = userData.user;

    authBox.style.display = "none";
    showMessage("Checking account permissions...");

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      showMessage(profileError.message, true);
      return;
    }

    if (profile && profile.role === "admin") {
      await showAdminDashboard();
      return;
    }

    const { data: seller, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    if (!seller) {
      showCreateStoreForm(user);
      return;
    }

    showSellerDashboard(seller);
  }

  // SELLER REGISTRATION

  function showCreateStoreForm(user) {
    dashboard.innerHTML = `
      <h3>Create Your Seller Store</h3>

      <label>Store Name</label>
      <input id="gm-store-name" type="text" placeholder="Your store name">

      <label>Country</label>
      <input id="gm-country" type="text" placeholder="Your country">

      <label>Store Description</label>
      <textarea id="gm-store-description" placeholder="Describe your store"></textarea>

      <button id="gm-create-store" type="button">Create Store</button>
    `;

    document.getElementById("gm-create-store")
      .addEventListener("click", async () => {
        const storeName = document.getElementById("gm-store-name").value.trim();
        const country = document.getElementById("gm-country").value.trim();
        const description = document.getElementById("gm-store-description").value.trim();

        if (!storeName || !country) {
          showMessage("Enter your store name and country.", true);
          return;
        }

        showMessage("Creating your store...");

        const { error } = await supabase.from("sellers").insert({
          user_id: user.id,
          store_name: storeName,
          owner_name: user.email,
          email: user.email,
          country,
          description,
          subscription_status: "pending",
          is_approved: false
        });

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage("Your store has been submitted for review.");
        await loadDashboard();
      });
  }

  // SELLER DASHBOARD

  async function showSellerDashboard(seller) {
    dashboard.innerHTML = `
      <h2>Seller Dashboard</h2>
      <h3>${escapeHTML(seller.store_name)}</h3>

      <p>Store status: ${seller.is_approved ? "Approved" : "Pending approval"}</p>

      <button id="gm-logout" type="button">Sign Out</button>

      <hr>
      <h3>Add New Product</h3>

      <label>Product Name</label>
      <input id="gm-product-name" type="text">

      <label>Price (EUR)</label>
      <input id="gm-product-price" type="number" min="0.01" step="0.01">

      <label>Category</label>
      <input id="gm-product-category" type="text" placeholder="Electronics, Fashion...">

      <label>Image URL</label>
      <input id="gm-product-image" type="url" placeholder="https://...">

      <label>Description</label>
      <textarea id="gm-product-description"></textarea>

      <label>Stock Quantity</label>
      <input id="gm-product-stock" type="number" min="0" value="1">

      <button id="gm-add-product" type="button">Submit Product</button>

      <div id="gm-my-products"></div>
    `;

    document.getElementById("gm-logout")
      .addEventListener("click", logout);

    document.getElementById("gm-add-product")
      .addEventListener("click", async () => {
        const name = document.getElementById("gm-product-name").value.trim();
        const price = Number(document.getElementById("gm-product-price").value);
        const category = document.getElementById("gm-product-category").value.trim();
        const image = document.getElementById("gm-product-image").value.trim();
        const description = document.getElementById("gm-product-description").value.trim();
        const stock = Number(document.getElementById("gm-product-stock").value);

        if (!name || !Number.isFinite(price) || price <= 0) {
          showMessage("Enter a product name and a valid price.", true);
          return;
        }

        if (!Number.isInteger(stock) || stock < 0) {
          showMessage("Enter a valid stock quantity.", true);
          return;
        }

        showMessage("Submitting product...");

        const { error } = await supabase.from("products").insert({
          seller_id: seller.id,
          name,
          name_en: name,
          price,
          price_eur: price,
          category,
          image_url: image,
          description,
          description_en: description,
          stock,
          is_active: true,
          approval_status: "pending"
        });

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage("Product submitted for approval.");
        await loadMyProducts(seller);
      });

    await loadMyProducts(seller);
  }

  async function loadMyProducts(seller) {
    const container = document.getElementById("gm-my-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("id, name, price_eur, approval_status, stock")
      .eq("seller_id", seller.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = error.message;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>You have not added any products yet.</p>";
      return;
    }

    container.innerHTML = `
      <h3>My Products</h3>
      ${data.map(product => `
        <div class="gm-product-item">
          <strong>${escapeHTML(product.name)}</strong>
          <p>€${Number(product.price_eur || 0).toFixed(2)}</p>
          <p>Status: ${escapeHTML(product.approval_status || "Pending")}</p>
          <p>Stock: ${Number(product.stock || 0)}</p>
          <button type="button" data-delete-product="${escapeHTML(product.id)}">
            Delete
          </button>
        </div>
      `).join("")}
    `;

    container.querySelectorAll("[data-delete-product]").forEach(button => {
      button.addEventListener("click", async () => {
        const productId = button.getAttribute("data-delete-product");

        if (!confirm("Are you sure you want to delete this product?")) return;

        const { error } = await supabase
          .from("products")
          .delete()
          .eq("id", productId)
          .eq("seller_id", seller.id);

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage("Product deleted.");
        await loadMyProducts(seller);
      });
    });
  }

  // ADMIN DASHBOARD

  async function showAdminDashboard() {
    dashboard.innerHTML = `
      <h2>GLOBAL MARKET Admin Panel</h2>
      <p>Welcome, Administrator.</p>

      <button id="gm-admin-logout" type="button">Sign Out</button>

      <hr>

      <h3>Seller Management</h3>
      <div id="gm-admin-sellers">Loading sellers...</div>

      <hr>

      <h3>Product Management</h3>
      <div id="gm-admin-products">Loading products...</div>
    `;

    document.getElementById("gm-admin-logout")
      .addEventListener("click", logout);

    await loadAdminSellers();
    await loadAdminProducts();
  }

  async function loadAdminSellers() {
    const container = document.getElementById("gm-admin-sellers");
    if (!container) return;

    const { data, error } = await supabase
      .from("sellers")
      .select("id, store_name, email, country, description, is_approved, subscription_status, created_at")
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
      <div class="gm-product-item">
        <h4>${escapeHTML(seller.store_name)}</h4>
        <p>Email: ${escapeHTML(seller.email)}</p>
        <p>Country: ${escapeHTML(seller.country)}</p>
        <p>Description: ${escapeHTML(seller.description)}</p>
        <p>Approval: ${seller.is_approved ? "Approved" : "Not approved"}</p>
        <p>Subscription: ${escapeHTML(seller.subscription_status || "Pending")}</p>

        <button
          type="button"
          data-seller-action="approve"
          data-seller-id="${escapeHTML(seller.id)}">
          Approve Store
        </button>

        <button
          type="button"
          data-seller-action="reject"
          data-seller-id="${escapeHTML(seller.id)}">
          Reject Store
        </button>
      </div>
    `).join("");

    container.querySelectorAll("[data-seller-action]").forEach(button => {
      button.addEventListener("click", async () => {
        const sellerId = button.getAttribute("data-seller-id");
        const action = button.getAttribute("data-seller-action");

        const approved = action === "approve";

        if (!confirm(
          approved
            ? "Approve this seller store?"
            : "Reject this seller store?"
        )) return;

        showMessage("Updating seller status...");

        const { error } = await supabase
          .from("sellers")
          .update({ is_approved: approved })
          .eq("id", sellerId);

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage(
          approved
            ? "Seller store approved."
            : "Seller store rejected."
        );

        await loadAdminSellers();
      });
    });
  }

  async function loadAdminProducts() {
    const container = document.getElementById("gm-admin-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("id, name, price_eur, category, approval_status, is_active, stock, seller_id")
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
      <div class="gm-product-item">
        <h4>${escapeHTML(product.name)}</h4>
        <p>Price: €${Number(product.price_eur || 0).toFixed(2)}</p>
        <p>Category: ${escapeHTML(product.category)}</p>
        <p>Status: ${escapeHTML(product.approval_status || "Pending")}</p>
        <p>Stock: ${Number(product.stock || 0)}</p>

        <button
          type="button"
          data-product-action="approve"
          data-product-id="${escapeHTML(product.id)}">
          Approve Product
        </button>

        <button
          type="button"
          data-product-action="reject"
          data-product-id="${escapeHTML(product.id)}">
          Reject Product
        </button>
      </div>
    `).join("");

    container.querySelectorAll("[data-product-action]").forEach(button => {
      button.addEventListener("click", async () => {
        const productId = button.getAttribute("data-product-id");
        const action = button.getAttribute("data-product-action");

        const approved = action === "approve";

        if (!confirm(
          approved
            ? "Approve this product?"
            : "Reject this product?"
        )) return;

        showMessage("Updating product status...");

        const { error } = await supabase
          .from("products")
          .update({
            approval_status: approved ? "approved" : "rejected",
            is_active: approved
          })
          .eq("id", productId);

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage(
          approved
            ? "Product approved and activated."
            : "Product rejected and deactivated."
        );

        await loadAdminProducts();
        await loadPublicProducts();
      });
    });
  }

  // PUBLIC MARKETPLACE

  async function loadPublicProducts() {
    const container = document.getElementById("gm-public-products");
    if (!container) return;

    const { data, error } = await supabase
      .from("products")
      .select("id, name, name_en, price_eur, image_url, description_en, category")
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      container.textContent = "Unable to load products.";
      console.error(error);
      return;
    }

    renderPublicProducts(data || []);
  }

  function renderPublicProducts(products) {
    const container = document.getElementById("gm-public-products");
    if (!container) return;

    const search = document.getElementById("gm-search");
    const categoryFilter = document.getElementById("gm-category-filter");

    const searchText = search ? search.value.trim().toLowerCase() : "";
    const selectedCategory = categoryFilter ? categoryFilter.value : "";

    const filtered = products.filter(product => {
      const name = product.name_en || product.name || "";
      const description = product.description_en || "";

      const matchesSearch =
        name.toLowerCase().includes(searchText) ||
        description.toLowerCase().includes(searchText);

      const matchesCategory =
        !selectedCategory || product.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });

    if (filtered.length === 0) {
      container.innerHTML = "<p>No approved products found.</p>";
      return;
    }

    container.innerHTML = filtered.map(product => `
      <article class="gm-public-product">
        ${
          product.image_url
            ? `<img src="${escapeHTML(product.image_url)}" alt="${escapeHTML(product.name)}" loading="lazy">`
            : ""
        }
        <h3>${escapeHTML(product.name_en || product.name)}</h3>
        <p>${escapeHTML(product.description_en || "")}</p>
        <strong>€${Number(product.price_eur || 0).toFixed(2)}</strong>
        <p>${escapeHTML(product.category || "")}</p>
      </article>
    `).join("");
  }

  function connectMarketplaceFilters() {
    const search = document.getElementById("gm-search");
    const categoryFilter = document.getElementById("gm-category-filter");

    if (search) {
      search.addEventListener("input", loadPublicProducts);
    }

    if (categoryFilter) {
      categoryFilter.addEventListener("change", loadPublicProducts);
    }
  }

  // CONNECT BUTTONS

  document.getElementById("gm-register")
    .addEventListener("click", register);

  document.getElementById("gm-login")
    .addEventListener("click", login);

  document.getElementById("gm-forgot")
    .addEventListener("click", forgotPassword);

  connectMarketplaceFilters();

  supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      showPasswordRecovery();
      return;
    }

    if (session && !recoveringPassword) {
      await loadDashboard();
    }

    if (!session) {
      dashboard.innerHTML = "";
      authBox.style.display = "block";
    }
  });

  loadPublicProducts();

  supabase.auth.getSession().then(({ data }) => {
    if (data.session && !recoveringPassword) {
      loadDashboard();
    }
  });

})();
