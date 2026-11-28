
// GLOBAL MARKET - Authentication and Seller Dashboard

(() => {
  const supabase = window.supabaseClient;

  if (!supabase) {
    console.error("Supabase connection not found.");
    return;
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const sellSection =
    document.getElementById("sell") ||
    document.querySelector("main") ||
    document.body;

  const app = document.createElement("section");
  app.id = "global-market-app";
  app.className = "auth-section";
  app.innerHTML = `
    <div class="auth-form">
      <h2>GLOBAL MARKET Account</h2>
      <p>Sign in or create your account to start selling worldwide.</p>

      <div id="gm-auth">
        <label>Email</label>
        <input id="gm-email" type="email" placeholder="Your email" autocomplete="email">

        <label>Password</label>
        <input id="gm-password" type="password" placeholder="At least 6 characters" autocomplete="current-password">

        <div class="dashboard-grid">
          <button id="gm-login" type="button">Sign In</button>
          <button id="gm-register" type="button">Create Account</button>
        </div>
      </div>

      <div id="gm-message" class="auth-message" aria-live="polite"></div>
      <div id="gm-dashboard"></div>
    </div>
  `;

  sellSection.appendChild(app);

  const emailInput = document.getElementById("gm-email");
  const passwordInput = document.getElementById("gm-password");
  const message = document.getElementById("gm-message");
  const dashboard = document.getElementById("gm-dashboard");
  const authBox = document.getElementById("gm-auth");

  function showMessage(text, error = false) {
    message.textContent = text;
    message.style.color = error ? "#b42318" : "#147d62";
  }

  function getCredentials() {
    return {
      email: emailInput.value.trim(),
      password: passwordInput.value
    };
  }

  async function register() {
    const { email, password } = getCredentials();

    if (!email || password.length < 6) {
      showMessage("Enter a valid email and a password of at least 6 characters.", true);
      return;
    }

    showMessage("Creating your account...");

    const { data, error } = await supabase.auth.signUp({
      email,
      password
    });

    if (error) {
      showMessage(error.message, true);
      return;
    }

    if (!data.session) {
      showMessage("Account created. Please confirm your email, then sign in.");
      return;
    }

    showMessage("Account created successfully.");
    await loadDashboard();
  }

  async function login() {
    const { email, password } = getCredentials();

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

    showMessage("Signed in successfully.");
    await loadDashboard();
  }

  async function loadDashboard() {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
      dashboard.innerHTML = "";
      authBox.style.display = "block";
      return;
    }

    const user = sessionData.session.user;

    authBox.style.display = "none";

    const { data: seller, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      showMessage("Could not load seller account: " + error.message, true);
      return;
    }

    if (!seller) {
      showSellerSetup(user);
      return;
    }

    showSellerDashboard(seller);
  }

  function showSellerSetup(user) {
    dashboard.innerHTML = `
      <h3>Create Your Seller Store</h3>
      <p>Complete your store information to start selling.</p>

      <form id="gm-store-form">
        <label>Store Name</label>
        <input id="gm-store-name" required maxlength="100" placeholder="Your store name">

        <label>Country</label>
        <input id="gm-country" maxlength="100" placeholder="Your country">

        <label>Store Description</label>
        <textarea id="gm-store-description" placeholder="Describe your store"></textarea>

        <button type="submit">Create My Store</button>
      </form>
    `;

    document.getElementById("gm-store-form").addEventListener("submit", async (event) => {
      event.preventDefault();

      const storeName = document.getElementById("gm-store-name").value.trim();
      const country = document.getElementById("gm-country").value.trim();
      const description = document.getElementById("gm-store-description").value.trim();

      if (!storeName) {
        showMessage("Please enter a store name.", true);
        return;
      }

      showMessage("Creating your store...");

      const { error } = await supabase.from("sellers").insert({
        user_id: user.id,
        store_name: storeName,
        email: user.email,
        country,
        description,
        subscription_status: "pending",
        is_approved: false
      });

      if (error) {
        showMessage("Store creation failed: " + error.message, true);
        return;
      }

      showMessage("Your store has been created. It may require approval.");
      await loadDashboard();
    });
  }

  async function showSellerDashboard(seller) {
    dashboard.innerHTML = `
      <div class="dashboard">
        <h2>Seller Dashboard</h2>
        <p>Store: <strong id="gm-current-store"></strong></p>
        <p>Manage your products below.</p>

        <h3>Add New Product</h3>
        <form id="gm-product-form" class="product-form">
          <label>Product Name</label>
          <input id="gm-product-name" required maxlength="150" placeholder="Product name">

          <label>Price (EUR)</label>
          <input id="gm-product-price" type="number" min="0.01" step="0.01" required placeholder="Price in EUR">

          <label>Image URL</label>
          <input id="gm-product-image" type="url" placeholder="https://example.com/image.jpg">

          <label>Category</label>
          <input id="gm-product-category" placeholder="Electronics, Fashion, Home...">

          <label>Description</label>
          <textarea id="gm-product-description" placeholder="Product description"></textarea>

          <label>Stock</label>
          <input id="gm-product-stock" type="number" min="0" step="1" value="1">

          <button type="submit">Publish Product</button>
        </form>

        <h3>My Products</h3>
        <div id="gm-products">Loading products...</div>

        <button id="gm-logout" type="button">Sign Out</button>
      </div>
    `;

    document.getElementById("gm-current-store").textContent = seller.store_name;

    document.getElementById("gm-product-form").addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = document.getElementById("gm-product-name").value.trim();
      const price = Number(document.getElementById("gm-product-price").value);
      const imageUrl = document.getElementById("gm-product-image").value.trim();
      const category = document.getElementById("gm-product-category").value.trim();
      const description = document.getElementById("gm-product-description").value.trim();
      const stock = Number(document.getElementById("gm-product-stock").value);

      if (!name || !Number.isFinite(price) || price <= 0 ||
          !Number.isInteger(stock) || stock < 0) {
        showMessage("Check the product name, price and stock.", true);
        return;
      }

      showMessage("Publishing product...");

      const { error } = await supabase.from("products").insert({
        seller_id: seller.id,
        name,
        name_en: name,
        price,
        price_eur: price,
        image_url: imageUrl || null,
        category: category || null,
        description: description || null,
        description_en: description || null,
        stock,
        is_active: true,
        approval_status: "pending"
      });

      if (error) {
        showMessage("Product could not be published: " + error.message, true);
        return;
      }

      showMessage("Product submitted successfully.");
      event.target.reset();
      await loadProducts(seller);
    });

    document.getElementById("gm-logout").addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();
      if (error) {
        showMessage(error.message, true);
        return;
      }
      dashboard.innerHTML = "";
      authBox.style.display = "block";
      showMessage("You have signed out.");
    });

    await loadProducts(seller);
  }

  async function loadProducts(seller) {
    const list = document.getElementById("gm-products");
    if (!list) return;

    list.textContent = "Loading products...";

    const { data, error } = await supabase
      .from("products")
      .select("id, name, price_eur, price, approval_status")
      .eq("seller_id", seller.id)
      .order("created_at", { ascending: false });

    if (error) {
      list.textContent = "Could not load products: " + error.message;
      return;
    }

    if (!data || data.length === 0) {
      list.textContent = "You have not added any products yet.";
      return;
    }

    list.innerHTML = "";

    data.forEach((product) => {
      const item = document.createElement("div");
      item.className = "dashboard-card";

      const title = document.createElement("h4");
      title.textContent = product.name;

      const price = document.createElement("p");
      price.textContent = "€" + Number(product.price_eur ?? product.price).toFixed(2);

      const status = document.createElement("p");
      status.textContent = "Status: " + (product.approval_status || "pending");

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete Product";

      remove.addEventListener("click", async () => {
        if (!confirm("Are you sure you want to delete this product?")) return;

        const { error: deleteError } = await supabase
          .from("products")
          .delete()
          .eq("id", product.id)
          .eq("seller_id", seller.id);

        if (deleteError) {
          showMessage("Delete failed: " + deleteError.message, true);
          return;
        }

        showMessage("Product deleted.");
        await loadProducts(seller);
      });

      item.append(title, price, status, remove);
      list.appendChild(item);
    });
  }

  document.getElementById("gm-login").addEventListener("click", login);
  document.getElementById("gm-register").addEventListener("click", register);

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) {
      setTimeout(loadDashboard, 0);
    }
  });

  loadDashboard();
})();
