
(() => {
  const supabase = window.supabaseClient;

  if (!supabase) {
    console.error("Supabase connection not found.");
    return;
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const section =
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
        <input id="gm-email" type="email" placeholder="Your email">

        <label>Password</label>
        <input id="gm-password" type="password" placeholder="Your password">

        <button id="gm-login" type="button">Sign In</button>
        <button id="gm-register" type="button">Create Account</button>
        <button id="gm-forgot" type="button">Forgot Password?</button>
      </div>

      <div id="gm-message" class="auth-message"></div>
      <div id="gm-dashboard"></div>
    </div>
  `;

  section.appendChild(app);

  const emailInput = document.getElementById("gm-email");
  const passwordInput = document.getElementById("gm-password");
  const message = document.getElementById("gm-message");
  const dashboard = document.getElementById("gm-dashboard");
  const authBox = document.getElementById("gm-auth");

  function showMessage(text, error = false) {
    message.textContent = text;
    message.style.color = error ? "#b42318" : "#147d62";
  }

  function isRecoveryLink() {
    const hashParams = new URLSearchParams(
      window.location.hash.substring(1)
    );

    const queryParams = new URLSearchParams(
      window.location.search
    );

    return (
      hashParams.get("type") === "recovery" ||
      queryParams.get("type") === "recovery"
    );
  }

  function showPasswordRecovery() {
    authBox.style.display = "block";
    dashboard.innerHTML = "";

    authBox.innerHTML = `
      <h3>Reset Your Password</h3>
      <p>Choose a new password for your GLOBAL MARKET account.</p>

      <label>New Password</label>
      <input id="gm-new-password" type="password"
        placeholder="Enter new password">

      <label>Confirm New Password</label>
      <input id="gm-confirm-password" type="password"
        placeholder="Confirm new password">

      <button id="gm-save-password" type="button">
        Save New Password
      </button>
    `;

    document.getElementById("gm-save-password")
      .addEventListener("click", async () => {
        const newPassword =
          document.getElementById("gm-new-password").value;

        const confirmPassword =
          document.getElementById("gm-confirm-password").value;

        if (newPassword.length < 6) {
          showMessage("Password must be at least 6 characters.", true);
          return;
        }

        if (newPassword !== confirmPassword) {
          showMessage("Passwords do not match.", true);
          return;
        }

        showMessage("Updating password...");

        const { error } = await supabase.auth.updateUser({
          password: newPassword
        });

        if (error) {
          showMessage(error.message, true);
          return;
        }

        showMessage("Password updated successfully.");

        recoveringPassword = false;
        await supabase.auth.signOut();
        window.history.replaceState({}, document.title, window.location.pathname);
        window.location.reload();
      });
  }

  async function register() {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || password.length < 6) {
      showMessage("Enter email and password of at least 6 characters.", true);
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

    showMessage(
      data.session
        ? "Account created successfully."
        : "Check your email to confirm your account."
    );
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

    showMessage("Password recovery email sent. Check your inbox.");
  }

  async function loadDashboard() {
    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      showMessage("Please sign in first.", true);
      return;
    }

    const user = userData.user;

    authBox.style.display = "none";
    dashboard.innerHTML = "<p>Loading seller dashboard...</p>";

    let { data: seller, error } = await supabase
      .from("sellers")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    if (!seller) {
      dashboard.innerHTML = `
        <h2>Become a Seller</h2>
        <p>Create your store to start selling worldwide.</p>

        <label>Store Name</label>
        <input id="gm-store-name" placeholder="Your store name">

        <label>Country</label>
        <input id="gm-country" placeholder="Your country">

        <label>Store Description</label>
        <textarea id="gm-store-description"
          placeholder="Describe your store"></textarea>

        <button id="gm-create-store" type="button">
          Create My Store
        </button>
      `;

      document.getElementById("gm-create-store")
        .addEventListener("click", async () => {
          const storeName =
            document.getElementById("gm-store-name").value.trim();

          const country =
            document.getElementById("gm-country").value.trim();

          const description =
            document.getElementById("gm-store-description").value.trim();

          if (!storeName || !country) {
            showMessage("Enter your store name and country.", true);
            return;
          }

          showMessage("Creating your store...");

          const { error: createError } = await supabase
            .from("sellers")
            .insert({
              user_id: user.id,
              store_name: storeName,
              email: user.email,
              country,
              description,
              subscription_status: "pending",
              is_approved: false
            });

          if (createError) {
            showMessage(createError.message, true);
            return;
          }

          showMessage("Your store has been created.");
          await loadDashboard();
        });

      return;
    }

    dashboard.innerHTML = `
      <div class="dashboard">
        <h2>Seller Dashboard</h2>
        <h3 id="gm-store-title"></h3>
        <p>Manage your store and products.</p>

        <div class="dashboard-card">
          <h3>Add New Product</h3>

          <label>Product Name</label>
          <input id="gm-product-name" placeholder="Product name">

          <label>Price (EUR)</label>
          <input id="gm-product-price" type="number"
            min="0.01" step="0.01" placeholder="Example: 35">

          <label>Product Image URL</label>
          <input id="gm-product-image" type="url"
            placeholder="https://example.com/image.jpg">

          <label>Category</label>
          <input id="gm-product-category" placeholder="Electronics, Fashion...">

          <label>Description</label>
          <textarea id="gm-product-description"
            placeholder="Product description"></textarea>

          <label>Stock Quantity</label>
          <input id="gm-product-stock" type="number"
            min="0" value="1">

          <button id="gm-add-product" type="button">Add Product</button>
        </div>

        <div class="dashboard-card">
          <h3>My Products</h3>
          <div id="gm-product-list">Loading products...</div>
        </div>

        <button id="gm-logout" type="button">Sign Out</button>
      </div>
    `;

    document.getElementById("gm-store-title").textContent =
      seller.store_name;

    await loadProducts(seller.id);

    document.getElementById("gm-add-product")
      .addEventListener("click", async () => {
        const name = document.getElementById("gm-product-name").value.trim();
        const price = Number(document.getElementById("gm-product-price").value);
        const imageUrl = document.getElementById("gm-product-image").value.trim();
        const category = document.getElementById("gm-product-category").value.trim();
        const description = document.getElementById("gm-product-description").value.trim();
        const stock = Number(document.getElementById("gm-product-stock").value);

        if (!name || !Number.isFinite(price) || price <= 0 ||
            !Number.isInteger(stock) || stock < 0) {
          showMessage("Enter a product name, valid price and stock.", true);
          return;
        }

        showMessage("Adding product...");

        const { error: productError } = await supabase
          .from("products")
          .insert({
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

        if (productError) {
          showMessage(productError.message, true);
          return;
        }

        showMessage("Product submitted successfully.");
        await loadProducts(seller.id);
      });

    document.getElementById("gm-logout")
      .addEventListener("click", async () => {
        await supabase.auth.signOut();
        window.location.reload();
      });
  }

  async function loadProducts(sellerId) {
    const list = document.getElementById("gm-product-list");

    const { data: products, error } = await supabase
      .from("products")
      .select("*")
      .eq("seller_id", sellerId)
      .order("created_at", { ascending: false });

    if (error) {
      list.textContent = error.message;
      return;
    }

    if (!products || products.length === 0) {
      list.textContent = "You have not added any products yet.";
      return;
    }

    list.innerHTML = "";

    products.forEach((product) => {
      const item = document.createElement("div");
      item.className = "dashboard-card";

      const title = document.createElement("h4");
      title.textContent = product.name;

      const price = document.createElement("p");
      price.textContent = `€${Number(product.price).toFixed(2)}`;

      const status = document.createElement("p");
      status.textContent =
        `Status: ${product.approval_status || "Pending"}`;

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "Delete Product";

      deleteButton.addEventListener("click", async () => {
        if (!confirm("Are you sure you want to delete this product?")) {
          return;
        }

        const { error: deleteError } = await supabase
          .from("products")
          .delete()
          .eq("id", product.id)
          .eq("seller_id", sellerId);

        if (deleteError) {
          showMessage(deleteError.message, true);
          return;
        }

        showMessage("Product deleted.");
        await loadProducts(sellerId);
      });

      item.append(title, price, status, deleteButton);
      list.appendChild(item);
    });
  }

  
  let recoveringPassword = false;

  document.getElementById("gm-login")
    .addEventListener("click", login);

  document.getElementById("gm-register")
    .addEventListener("click", register);

  document.getElementById("gm-forgot")
    .addEventListener("click", forgotPassword);

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveringPassword = true;
      showPasswordRecovery();
      return;
    }

    if (recoveringPassword) return;

    if (
      (event === "INITIAL_SESSION" || event === "SIGNED_IN") &&
      session &&
      session.user
    ) {
      setTimeout(() => {
        if (!recoveringPassword) {
          loadDashboard();
        }
      }, 0);
    }
  });

  // GLOBAL MARKET - Public Marketplace

  const publicProducts = document.getElementById("gm-public-products");
  const searchInput = document.getElementById("gm-search");
  const categoryFilter = document.getElementById("gm-category-filter");

  let marketplaceProducts = [];

  async function loadPublicProducts() {
    if (!publicProducts) return;

    publicProducts.innerHTML = "<p>Loading products...</p>";

    const { data, error } = await supabase
      .from("products")
      .select("id, name, name_en, price, price_eur, image_url, category, description, description_en")
      .eq("is_active", true)
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false });

    if (error) {
      publicProducts.textContent = "Unable to load products. Please try again later.";
      console.error("Marketplace error:", error.message);
      return;
    }

    marketplaceProducts = data || [];
    renderPublicProducts();
  }

  function renderPublicProducts() {
    if (!publicProducts) return;

    const search = searchInput
      ? searchInput.value.trim().toLowerCase()
      : "";

    const category = categoryFilter
      ? categoryFilter.value
      : "";

    const filtered = marketplaceProducts.filter((product) => {
      const name = product.name_en || product.name || "";
      const description =
        product.description_en || product.description || "";

      const matchesSearch =
        name.toLowerCase().includes(search) ||
        description.toLowerCase().includes(search);

      const matchesCategory =
        !category || product.category === category;

      return matchesSearch && matchesCategory;
    });

    publicProducts.innerHTML = "";

    if (filtered.length === 0) {
      publicProducts.innerHTML =
        "<p>No approved products available yet. Check back soon.</p>";
      return;
    }

    filtered.forEach((product) => {
      const card = document.createElement("article");
      card.className = "public-product-card";

      if (product.image_url) {
        const image = document.createElement("img");
        image.src = product.image_url;
        image.alt = product.name_en || product.name || "Product";
        image.loading = "lazy";
        card.appendChild(image);
      }

      const title = document.createElement("h3");
      title.textContent = product.name_en || product.name || "Product";

      const price = document.createElement("p");
      const amount = product.price_eur ?? product.price;
      price.textContent =
        amount == null ? "Price unavailable" : "€" + Number(amount).toFixed(2);

      const categoryText = document.createElement("p");
      categoryText.textContent = product.category || "General";

      const description = document.createElement("p");
      description.textContent =
        product.description_en || product.description || "";

      card.append(title, price, categoryText, description);
      publicProducts.appendChild(card);
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", renderPublicProducts);
  }

  if (categoryFilter) {
    categoryFilter.addEventListener("change", renderPublicProducts);
  }

  loadPublicProducts();

})();
